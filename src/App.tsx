import React, { useState, useEffect, useRef, useMemo } from 'react';
import './App.css';
import { tables, reducers } from './module_bindings';
import type * as Types from './module_bindings/types';
import { useSpacetimeDB, useTable, useReducer } from 'spacetimedb/react';
import { Identity } from 'spacetimedb';

const ICE_CONFIG = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }]
};

type StreamQuality = 'sd' | 'hd' | 'fhd';

const VIDEO_PRESETS: Record<StreamQuality, MediaTrackConstraints> = {
  sd: { width: { ideal: 854 }, height: { ideal: 480 }, frameRate: { ideal: 24 } },
  hd: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  fhd: { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } },
};

type MediaSettings = {
  webcam: boolean;
  screenShare: boolean;
  quality: StreamQuality;
};

const DEFAULT_MEDIA: MediaSettings = {
  webcam: true,
  screenShare: false,
  quality: 'hd',
};

function App() {
  const [newName, setNewName] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const pcs = useRef<Record<string, RTCPeerConnection>>({});
  const localStreamRef = useRef<MediaStream | null>(null);
  const mediaEffectGenRef = useRef(0);
  const lastGoodMediaRef = useRef<MediaSettings>(DEFAULT_MEDIA);

  const [mediaSettings, setMediaSettings] = useState<MediaSettings>(DEFAULT_MEDIA);
  const [isMediaModalOpen, setIsMediaModalOpen] = useState(false);
  const [mediaModalDraft, setMediaModalDraft] = useState<MediaSettings>(DEFAULT_MEDIA);
  const [mediaError, setMediaError] = useState<string | null>(null);
  
  const { identity, isActive: connected } = useSpacetimeDB();
  const setName = useReducer(reducers.setName);
  const sendMessage = useReducer(reducers.sendMessage);
  const createRoom = useReducer(reducers.createRoom);
  const joinRoom = useReducer(reducers.joinRoom);
  const leaveRoom = useReducer(reducers.leaveRoom);
  const sendRtcSignal = useReducer(reducers.sendRtcSignal);
  const clearRtcSignals = useReducer(reducers.clearRtcSignals);

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [isSubmittingName, setIsSubmittingName] = useState(false);

  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [channelNameInput, setChannelNameInput] = useState('');
  const [channelError, setChannelError] = useState<string | null>(null);
  const [isCreatingChannel, setIsCreatingChannel] = useState(false);

  const closeCreateChannelModal = () => {
    setIsCreateChannelOpen(false);
    setChannelNameInput('');
    setChannelError(null);
  };

  const handleLogout = () => {
    const HOST = import.meta.env.VITE_SPACETIMEDB_HOST ?? 'ws://localhost:3000';
    const DB_NAME = import.meta.env.VITE_SPACETIMEDB_DB_NAME ?? 'quickstart-chat';
    const TOKEN_KEY = `${HOST}/${DB_NAME}/auth_token`;
    localStorage.removeItem(TOKEN_KEY);
    window.location.reload();
  };

  const [allUsers, usersLoading] = useTable(tables.user);
  const [allRooms, roomsLoading] = useTable(tables.room);
  const [allMessages] = useTable(tables.message);
  
  const currentUser = useMemo(() => 
    allUsers.find(u => u.identity.isEqual(identity as any)), 
  [allUsers, identity]);

  const currentRoomId = currentUser?.roomId;
  const currentRoom = useMemo(() => 
    allRooms.find(r => r.name === currentRoomId),
  [allRooms, currentRoomId]);

  const roomUsers = useMemo(() => 
    allUsers.filter(u => u.roomId === currentRoomId && u.online),
  [allUsers, currentRoomId]);

  const roomMessages = useMemo(() => 
    allMessages.filter(m => m.roomId === currentRoomId).sort((a, b) => Number(a.sent.microsSinceUnixEpoch - b.sent.microsSinceUnixEpoch)),
  [allMessages, currentRoomId]);

  const allUsersRef = useRef(allUsers);
  allUsersRef.current = allUsers;

  const getPC = (otherIdentity: string) => {
    if (pcs.current[otherIdentity]) return pcs.current[otherIdentity];

    const pc = new RTCPeerConnection(ICE_CONFIG);
    pcs.current[otherIdentity] = pc;

    const stream = localStreamRef.current ?? localStream;
    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        sendRtcSignal({
          receiver: Identity.fromString(otherIdentity),
          content: JSON.stringify({ type: 'candidate', candidate: event.candidate })
        });
      }
    };

    pc.ontrack = (event) => {
      setRemoteStreams(prev => ({
        ...prev,
        [otherIdentity]: event.streams[0]
      }));
    };

    pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'disconnected' || pc.connectionState === 'closed') {
            setRemoteStreams(prev => {
                const next = { ...prev };
                delete next[otherIdentity];
                return next;
            });
        }
    };

    return pc;
  };

  useEffect(() => {
    if (!connected || !currentRoomId) {
      mediaEffectGenRef.current++;
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
      setLocalStream(null);
      Object.values(pcs.current).forEach((pc) => pc.close());
      pcs.current = {};
      setRemoteStreams({});
      return;
    }

    const gen = ++mediaEffectGenRef.current;
    let mic: MediaStream | null = null;
    let cam: MediaStream | null = null;
    let display: MediaStream | null = null;

    const syncStreamToPeers = async (stream: MediaStream) => {
      if (!identity) return;
      const v = stream.getVideoTracks()[0] ?? null;
      const a = stream.getAudioTracks()[0] ?? null;
      const me = identity.toHexString();

      for (const otherHex of Object.keys(pcs.current)) {
        const pc = pcs.current[otherHex];
        const videoSender = pc.getSenders().find((s) => s.track?.kind === 'video');
        const audioSender = pc.getSenders().find((s) => s.track?.kind === 'audio');
        let needsRenego = false;

        if (videoSender) {
          await videoSender.replaceTrack(v);
        } else if (v) {
          pc.addTrack(v, stream);
          needsRenego = true;
        }

        if (audioSender) {
          await audioSender.replaceTrack(a);
        } else if (a) {
          pc.addTrack(a, stream);
          needsRenego = true;
        }

        if (needsRenego && me > otherHex && pc.signalingState === 'stable') {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          const peer = allUsersRef.current.find((u) => u.identity.toHexString() === otherHex);
          if (peer) {
            sendRtcSignal({
              receiver: peer.identity,
              content: JSON.stringify({ type: 'offer', offer }),
            });
          }
        }
      }
    };

    (async () => {
      const { webcam, screenShare, quality } = mediaSettings;

      localStreamRef.current?.getTracks().forEach((t) => t.stop());

      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        if (gen !== mediaEffectGenRef.current) {
          mic.getTracks().forEach((t) => t.stop());
          return;
        }

        let videoTrack: MediaStreamTrack | undefined;

        if (screenShare) {
          try {
            display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
          } catch (e: unknown) {
            const name = e instanceof DOMException ? e.name : '';
            const msg =
              name === 'NotAllowedError' || name === 'AbortError'
                ? 'Screen share was cancelled or denied.'
                : e instanceof Error
                  ? e.message
                  : 'Screen share failed.';
            console.error('Media Error:', e);
            mic.getTracks().forEach((t) => t.stop());
            display?.getTracks().forEach((t) => t.stop());
            setMediaSettings({ ...lastGoodMediaRef.current });
            setMediaError(msg);
            return;
          }
          if (gen !== mediaEffectGenRef.current) {
            display.getTracks().forEach((t) => t.stop());
            mic.getTracks().forEach((t) => t.stop());
            return;
          }
          videoTrack = display.getVideoTracks()[0];
          if (videoTrack) {
            videoTrack.addEventListener('ended', () => {
              setMediaSettings((s) => ({ ...s, screenShare: false }));
            });
          }
        } else if (webcam) {
          cam = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: VIDEO_PRESETS[quality],
          });
          if (gen !== mediaEffectGenRef.current) {
            cam.getTracks().forEach((t) => t.stop());
            mic.getTracks().forEach((t) => t.stop());
            return;
          }
          videoTrack = cam.getVideoTracks()[0];
        }

        const stream = new MediaStream();
        const at = mic.getAudioTracks()[0];
        if (at) stream.addTrack(at);
        if (videoTrack) stream.addTrack(videoTrack);

        if (gen !== mediaEffectGenRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        localStreamRef.current = stream;
        setLocalStream(stream);
        lastGoodMediaRef.current = {
          webcam,
          screenShare,
          quality,
        };
        setMediaError(null);

        await syncStreamToPeers(stream);
      } catch (err: unknown) {
        mic?.getTracks().forEach((t) => t.stop());
        cam?.getTracks().forEach((t) => t.stop());
        display?.getTracks().forEach((t) => t.stop());
        const msg = err instanceof Error ? err.message : 'Could not access camera or microphone.';
        console.error('Media Error:', err);
        setMediaSettings({ ...lastGoodMediaRef.current });
        setMediaError(msg);
      }
    })();

    return () => {
      mediaEffectGenRef.current++;
    };
  }, [connected, currentRoomId, identity, mediaSettings.webcam, mediaSettings.screenShare, mediaSettings.quality]);

  const handleIncomingSignal = async (signal: Types.RtcSignal) => {
    const senderId = signal.sender.toHexString();
    const data = JSON.parse(signal.content);
    const pc = getPC(senderId);

    if (data.type === 'offer') {
      await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      sendRtcSignal({
        receiver: signal.sender,
        content: JSON.stringify({ type: 'answer', answer })
      });
    } else if (data.type === 'answer') {
      await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
    } else if (data.type === 'candidate') {
      await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
    }
    
    clearRtcSignals();
  };

  const [allSignals] = useTable(tables.rtc_signal, {
    onInsert: (signal: Types.RtcSignal) => {
      if (identity && signal.receiver.isEqual(identity)) {
        handleIncomingSignal(signal);
      }
    }
  });

  // Initiate calls to new users in room
  useEffect(() => {
    if (!localStream || !identity) return;

    roomUsers.forEach(async (user) => {
      const otherId = user.identity.toHexString();
      if (otherId === identity.toHexString()) return;

      // Logic: Only initiate if my identity is "lexicographically higher" to avoid double calling
      // Or just if we don't have a connection yet.
      if (!pcs.current[otherId] && identity.toHexString() > otherId) {
        const pc = getPC(otherId);
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        sendRtcSignal({
          receiver: user.identity,
          content: JSON.stringify({ type: 'offer', offer })
        });
      }
    });
  }, [roomUsers.length, !!localStream]);

  if (!connected || !identity) {
    return <div className="modal-overlay"><h1 className="animate-fade-in">Connecting to SpacetimeDB...</h1></div>;
  }

  // Wait for our own user row to arrive (subscription batch not yet applied)
  if (!currentUser && usersLoading) {
    return <div className="modal-overlay"><h1 className="animate-fade-in">Loading profile...</h1></div>;
  }

  if (!currentUser?.name) {
    return (
      <div className="modal-overlay">
        <div className="modal-content glass animate-fade-in">
          <h2>Welcome to Spacerate</h2>
          <p>What should we call you?</p>
          <form onSubmit={async (e) => { 
            e.preventDefault(); 
            const trimmedName = newName.trim();
            if (trimmedName) {
              setIsSubmittingName(true);
              setNameError(null);
              try {
                  await setName({ name: trimmedName });
              } catch (err: any) {
                  setNameError(err.message || 'Failed to set name');
              } finally {
                  setIsSubmittingName(false);
              }
            }
          }}>
            <input autoFocus placeholder="Enter your name..." value={newName} onChange={e => setNewName(e.target.value)} />
            {nameError && <div style={{ color: '#ff4b2b', fontSize: '0.8rem', marginTop: '5px' }}>{nameError}</div>}
            <button className="btn-primary" type="submit" disabled={!newName.trim() || isSubmittingName}>
              {isSubmittingName ? 'Joining...' : 'Start Chatting'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="app-container">
      {/* Sidebar */}
      <div className="sidebar glass">
        <div className="brand">
          <h2 style={{ background: 'linear-gradient(to right, #8a2be2, #00d2ff)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>Spacerate</h2>
        </div>
        
        <div className="room-list">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
            <h4 style={{ color: 'var(--text-muted)' }}>CHANNELS</h4>
            <button
              type="button"
              className="btn-ghost"
              style={{ padding: '4px' }}
              title="New channel"
              aria-label="Create new channel"
              onClick={() => {
                setChannelNameInput('');
                setChannelError(null);
                setIsCreateChannelOpen(true);
              }}
            >
              +
            </button>
          </div>
          {allRooms.map(r => (
            <div 
              key={r.name} 
              className={`room-item ${currentRoomId === r.name ? 'active' : ''}`}
              onClick={() => joinRoom({ name: r.name })}
            >
              <span># {r.name}</span>
            </div>
          ))}
        </div>

        <div className="user-list">
           <h4 style={{ color: 'var(--text-muted)', marginBottom: '10px' }}>USERS</h4>
           {allUsers.filter(u => u.online).map(u => (
             <div key={u.identity.toHexString()} className="user-item">
               <div className="status-dot status-online"></div>
               <span style={{ fontSize: '0.9rem' }}>{u.name || 'Anonymous'}</span>
               {u.identity.isEqual(identity) && <span style={{ fontSize: '0.7rem', opacity: 0.5 }}>(You)</span>}
             </div>
           ))}
        </div>

        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '10px', padding: '12px', borderRadius: '12px', background: 'rgba(0,0,0,0.2)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="status-dot status-online"></div>
            <div style={{ flex: 1, overflow: 'hidden' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{currentUser.name}</div>
              <div style={{ fontSize: '0.7rem', opacity: 0.5, fontFamily: 'monospace' }}>
                ID: {identity.toHexString().substring(0, 8)}...
              </div>
            </div>
            <button className="btn-ghost" style={{ padding: '4px' }} title="Edit Profile" onClick={() => setIsEditingName(true)}>⚙️</button>
          </div>
          <button 
            className="btn-ghost" 
            style={{ fontSize: '0.8rem', color: '#ff4b2b', width: '100%', textAlign: 'left', padding: '4px 8px' }}
            onClick={handleLogout}
          >
            Log Out
          </button>
        </div>
      </div>

      {isCreateChannelOpen && (
        <div
          className="modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeCreateChannelModal();
          }}
        >
          <div
            className="modal-content glass animate-fade-in"
            role="dialog"
            aria-labelledby="create-channel-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="create-channel-title">New channel</h3>
            <p style={{ fontSize: '0.8rem', opacity: 0.7, marginTop: '-12px' }}>
              Pick a name. You will join it automatically.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmed = channelNameInput.trim();
                if (!trimmed) return;
                setIsCreatingChannel(true);
                setChannelError(null);
                try {
                  await createRoom({ name: trimmed });
                  closeCreateChannelModal();
                } catch (err: unknown) {
                  const message = err instanceof Error ? err.message : 'Failed to create channel';
                  setChannelError(message);
                } finally {
                  setIsCreatingChannel(false);
                }
              }}
            >
              <input
                autoFocus
                placeholder="e.g. standup, lobby..."
                value={channelNameInput}
                onChange={(e) => setChannelNameInput(e.target.value)}
                aria-invalid={!!channelError}
                aria-describedby={channelError ? 'create-channel-error' : undefined}
              />
              {channelError && (
                <div id="create-channel-error" style={{ color: '#ff4b2b', fontSize: '0.8rem', marginTop: '-8px' }}>
                  {channelError}
                </div>
              )}
              <div style={{ display: 'flex', gap: '10px', marginTop: '4px' }}>
                <button className="btn-primary" type="submit" disabled={!channelNameInput.trim() || isCreatingChannel}>
                  {isCreatingChannel ? 'Creating…' : 'Create channel'}
                </button>
                <button
                  type="button"
                  className="btn-ghost"
                  disabled={isCreatingChannel}
                  onClick={closeCreateChannelModal}
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isMediaModalOpen && (
        <div
          className="modal-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsMediaModalOpen(false);
          }}
        >
          <div
            className="modal-content modal-content--wide glass animate-fade-in"
            role="dialog"
            aria-labelledby="stream-settings-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="stream-settings-title">Stream settings</h3>
            <p className="modal-subtitle">Applies to this call. Screen share uses your display capture; quality applies to the webcam only.</p>

            <div className="media-settings">
              <label className="media-setting-row">
                <span className="media-setting-label">Webcam</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mediaModalDraft.webcam}
                  disabled={mediaModalDraft.screenShare}
                  className={`media-toggle ${mediaModalDraft.webcam ? 'media-toggle--on' : ''}`}
                  onClick={() =>
                    setMediaModalDraft((d) => ({
                      ...d,
                      webcam: !d.webcam,
                    }))
                  }
                >
                  <span className="media-toggle-knob" />
                </button>
              </label>

              <label className="media-setting-row">
                <span className="media-setting-label">Screen share</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mediaModalDraft.screenShare}
                  className={`media-toggle ${mediaModalDraft.screenShare ? 'media-toggle--on' : ''}`}
                  onClick={() =>
                    setMediaModalDraft((d) => {
                      const nextScreen = !d.screenShare;
                      return {
                        ...d,
                        screenShare: nextScreen,
                        webcam: nextScreen ? false : d.webcam,
                      };
                    })
                  }
                >
                  <span className="media-toggle-knob" />
                </button>
              </label>

              <label className="media-setting-row">
                <span className="media-setting-label">Webcam quality</span>
                <select
                  className="media-select"
                  value={mediaModalDraft.quality}
                  disabled={mediaModalDraft.screenShare}
                  onChange={(e) =>
                    setMediaModalDraft((d) => ({
                      ...d,
                      quality: e.target.value as StreamQuality,
                    }))
                  }
                >
                  <option value="sd">480p</option>
                  <option value="hd">720p</option>
                  <option value="fhd">1080p</option>
                </select>
              </label>
            </div>

            {mediaError && <div className="media-settings-error">{mediaError}</div>}

            <div className="modal-actions">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  setMediaSettings(mediaModalDraft);
                  setIsMediaModalOpen(false);
                }}
              >
                Apply
              </button>
              <button type="button" className="btn-ghost" onClick={() => setIsMediaModalOpen(false)}>
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {isEditingName && (
        <div className="modal-overlay">
          <div className="modal-content glass animate-fade-in">
            <h3>Update Profile</h3>
            <p style={{ fontSize: '0.8rem', opacity: 0.7, marginBottom: '15px' }}>Your identity is persistent across sessions.</p>
            <form onSubmit={async (e) => { 
                e.preventDefault(); 
                const trimmed = newName.trim();
                if (trimmed) {
                    setIsSubmittingName(true);
                    setNameError(null);
                    try {
                        await setName({ name: trimmed });
                        setIsEditingName(false);
                    } catch (err: any) {
                        setNameError(err.message || 'Failed to update name');
                    } finally {
                        setIsSubmittingName(false);
                    }
                }
            }}>
                <input autoFocus placeholder="New display name..." value={newName} onChange={e => setNewName(e.target.value)} />
                {nameError && <div style={{ color: '#ff4b2b', fontSize: '0.8rem', marginTop: '5px' }}>{nameError}</div>}
                <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                    <button className="btn-primary" type="submit" disabled={!newName.trim() || isSubmittingName}>
                        {isSubmittingName ? 'Saving...' : 'Save Changes'}
                    </button>
                    <button className="btn-ghost" type="button" onClick={() => { setIsEditingName(false); setNameError(null); }}>Cancel</button>
                </div>
            </form>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="main-content">
        <div className="header glass">
          <h3>{currentRoomId ? `# ${currentRoomId}` : 'Select a Room'}</h3>
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            {currentRoomId && (
              <button
                type="button"
                className="btn-ghost glass"
                style={{ border: '1px solid var(--glass-border)' }}
                title="Camera, screen share, and quality"
                onClick={() => {
                  setMediaModalDraft(mediaSettings);
                  setMediaError(null);
                  setIsMediaModalOpen(true);
                }}
              >
                Stream settings
              </button>
            )}
            {currentRoomId && (
              <button className="glass" style={{ color: 'white', borderColor: '#ff4b2b' }} onClick={() => leaveRoom()}>
                Leave Call
              </button>
            )}
          </div>
        </div>

        <div className="layout-grid">
          <div className="video-grid">
            {!currentRoomId && (
                <div style={{ gridColumn: '1/-1', textAlign: 'center', opacity: 0.5 }}>
                    <p>Join a channel to start video streaming</p>
                </div>
            )}
            
            {localStream && (
              <div className="video-tile active">
                {localStream.getVideoTracks().length > 0 ? (
                  <video
                    key={localStream.id}
                    autoPlay
                    muted
                    playsInline
                    ref={(el) => {
                      if (el) el.srcObject = localStream;
                    }}
                  />
                ) : (
                  <div className="video-placeholder">
                    <span>Microphone only</span>
                  </div>
                )}
                <div className="video-label">
                  {currentUser.name} (Local)
                  {mediaSettings.screenShare && ' · Screen'}
                  {!mediaSettings.screenShare && !mediaSettings.webcam && ' · No camera'}
                </div>
              </div>
            )}

            {Object.entries(remoteStreams).map(([id, stream]) => {
                const user = allUsers.find(u => u.identity.toHexString() === id);
                return (
                    <div key={id} className="video-tile animate-fade-in">
                        <video autoPlay playsInline ref={el => { if (el) el.srcObject = stream; }} />
                        <div className="video-label">{user?.name || id.substring(0, 8)}</div>
                    </div>
                );
            })}
          </div>

          <div className="chat-panel glass">
             <div className="messages">
                {roomMessages.map((m, i) => {
                    const sender = allUsers.find(u => u.identity.isEqual(m.sender));
                    return (
                        <div key={i} className="message user-message">
                            <div style={{ fontWeight: 600, fontSize: '0.8rem', color: 'var(--secondary)', marginBottom: '4px' }}>
                                {sender?.name || 'Unknown'}
                            </div>
                            <div style={{ fontSize: '0.95rem' }}>{m.text}</div>
                        </div>
                    );
                })}
                {!currentRoomId && <div className="message system-message">Join a room to see chat</div>}
             </div>
             <form className="message-input-container glass" onSubmit={(e) => {
                 e.preventDefault();
                 if (newMessage.trim() && currentRoomId) {
                     sendMessage({ text: newMessage, roomId: currentRoomId });
                     setNewMessage('');
                 }
             }}>
                <textarea 
                    placeholder={currentRoomId ? `Message # ${currentRoomId}...` : "Join a room first"}
                    value={newMessage} 
                    disabled={!currentRoomId}
                    onChange={e => setNewMessage(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }}
                />
             </form>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
