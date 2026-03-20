// ─────────────────────────────────────────────────────────────────────────────
// IMPORTS
// ─────────────────────────────────────────────────────────────────────────────
import { schema, t, table, SenderError } from 'spacetimedb/server';

const user = table(
  { name: 'user', public: true, indexes: [{ accessor: 'name', name: 'user_name_idx', algorithm: 'btree', columns: ['name'] }] },
  {
    identity: t.identity().primaryKey(),
    name: t.string().optional(),
    online: t.bool(),
    roomId: t.string().optional(),
  }
);

const room = table(
  { name: 'room', public: true },
  {
    name: t.string().primaryKey(),
    creator: t.identity(),
  }
);

const rtc_signal = table(
  { name: 'rtc_signal', public: true },
  {
    id: t.u64().primaryKey().autoInc(),
    sender: t.identity().index(),
    receiver: t.identity().index(),
    content: t.string(), // Stringified JSON: { type: 'offer'|'answer'|'candidate', data: ... }
    sent: t.timestamp(),
  }
);

const message = table(
  { name: 'message', public: true },
  { sender: t.identity(), sent: t.timestamp(), text: t.string(), roomId: t.string().optional() }
);

const spacetimedb = schema({ user, room, rtc_signal, message });
export default spacetimedb;

function validateName(name: string) {
  if (!name) throw new SenderError('Names must not be empty');
}

export const set_name = spacetimedb.reducer(
  { name: t.string() },
  (ctx, { name }) => {
    validateName(name);
    const user = ctx.db.user.identity.find(ctx.sender);
    if (!user) throw new SenderError('Cannot set name for unknown user');
    console.info(`User ${ctx.sender} sets name to ${name}`);
    ctx.db.user.identity.update({ ...user, name });
  }
);

function validateMessage(text: string) {
  if (!text) throw new SenderError('Messages must not be empty');
}

export const send_message = spacetimedb.reducer(
  { text: t.string(), roomId: t.string().optional() },
  (ctx, { text, roomId }) => {
    validateMessage(text);
    console.info(`User ${ctx.sender} in room ${roomId || 'global'}: ${text}`);
    ctx.db.message.insert({
      sender: ctx.sender,
      text,
      sent: ctx.timestamp,
      roomId,
    });
  }
);

export const create_room = spacetimedb.reducer(
  { name: t.string() },
  (ctx, { name }) => {
    if (!name) throw new SenderError('Room name must not be empty');
    const existing = ctx.db.room.name.find(name);
    if (existing) throw new SenderError('Room already exists');
    ctx.db.room.insert({ name, creator: ctx.sender });
    // Auto join after create
    const user = ctx.db.user.identity.find(ctx.sender);
    if (user) ctx.db.user.identity.update({ ...user, roomId: name });
  }
);

export const join_room = spacetimedb.reducer(
  { name: t.string() },
  (ctx, { name }) => {
    const room = ctx.db.room.name.find(name);
    if (!room) throw new SenderError('Room does not exist');
    const user = ctx.db.user.identity.find(ctx.sender);
    if (!user) throw new SenderError('User not found');
    ctx.db.user.identity.update({ ...user, roomId: name });
  }
);

export const leave_room = spacetimedb.reducer(
  {},
  (ctx) => {
    const user = ctx.db.user.identity.find(ctx.sender);
    if (user) ctx.db.user.identity.update({ ...user, roomId: undefined });
  }
);

export const send_rtc_signal = spacetimedb.reducer(
  { receiver: t.identity(), content: t.string() },
  (ctx, { receiver, content }) => {
    ctx.db.rtc_signal.insert({
      id: 0n, // Auto-incremented
      sender: ctx.sender,
      receiver,
      content,
      sent: ctx.timestamp,
    });
  }
);

export const clear_rtc_signals = spacetimedb.reducer(
  {},
  (ctx) => {
    // Delete signals were I am the receiver (already processed)
    for (const signal of ctx.db.rtc_signal.receiver.filter(ctx.sender)) {
      ctx.db.rtc_signal.id.delete(signal.id);
    }
  }
);

// Called when the module is initially published
export const init = spacetimedb.init(_ctx => {});

export const onConnect = spacetimedb.clientConnected(ctx => {
  const user = ctx.db.user.identity.find(ctx.sender);
  if (user) {
    ctx.db.user.identity.update({ ...user, online: true });
  } else {
    ctx.db.user.insert({
      name: undefined,
      identity: ctx.sender,
      online: true,
      roomId: undefined,
    });
  }
});

export const onDisconnect = spacetimedb.clientDisconnected(ctx => {
  const user = ctx.db.user.identity.find(ctx.sender);
  if (user) {
    ctx.db.user.identity.update({ ...user, online: false, roomId: undefined });
  }
  // Also clean up my signals?
  for (const signal of ctx.db.rtc_signal.sender.filter(ctx.sender)) {
      ctx.db.rtc_signal.id.delete(signal.id);
  }
  for (const signal of ctx.db.rtc_signal.receiver.filter(ctx.sender)) {
      ctx.db.rtc_signal.id.delete(signal.id);
  }
});
