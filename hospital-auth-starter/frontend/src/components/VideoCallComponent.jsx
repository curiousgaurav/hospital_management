import React, { useEffect, useRef, useState } from 'react';

const VideoCallComponent = ({ appointmentId, doctorId, service, onClose }) => {
  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const [callStarted, setCallStarted] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoOff, setIsVideoOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [localStream, setLocalStream] = useState(null);

  useEffect(() => {
    startVideoCall();
    
    // Start call timer
    const timer = setInterval(() => {
      setCallDuration(prev => prev + 1);
    }, 1000);

    return () => {
      clearInterval(timer);
      cleanup();
    };
  }, []);

  const startVideoCall = async () => {
    try {
      console.log('🎥 Starting video call for appointment:', appointmentId);
      
      // Request camera and microphone access
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: true, 
        audio: true 
      });
      
      setLocalStream(stream);
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
        setCallStarted(true);
      }

      console.log('✅ Video call started successfully');
      
      // Here you would typically:
      // 1. Connect to signaling server (WebSocket)
      // 2. Create RTCPeerConnection
      // 3. Exchange offers/answers with remote peer
      // 4. Handle ICE candidates
      
      // For demo purposes, we'll simulate doctor joining after delay
      setTimeout(() => {
        simulateDoctorJoining();
      }, 3000);
      
    } catch (error) {
      console.error('❌ Video call error:', error);
      alert('Could not access camera/microphone. Please check your browser permissions.');
    }
  };

  const simulateDoctorJoining = () => {
    // This simulates the doctor joining the call
    // In real implementation, this would be triggered by WebRTC events
    console.log('👨‍⚕️ Doctor joined the call');
  };

  const toggleMute = () => {
    if (localStream) {
      localStream.getAudioTracks().forEach(track => {
        track.enabled = isMuted;
      });
      setIsMuted(!isMuted);
    }
  };

  const toggleVideo = () => {
    if (localStream) {
      localStream.getVideoTracks().forEach(track => {
        track.enabled = isVideoOff;
      });
      setIsVideoOff(!isVideoOff);
    }
  };

  const endCall = () => {
    cleanup();
    
    // Send call end event to backend
    fetch(`${import.meta.env.VITE_API_URL}/api/doctor/video-call/end`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      },
      body: JSON.stringify({
        appointmentId,
        duration: Math.floor(callDuration / 60),
        notes: 'Call completed successfully'
      })
    }).catch(console.error);
    
    onClose();
  };

  const cleanup = () => {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  if (!callStarted) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center z-50">
        <div className="bg-white rounded-lg p-8 text-center">
          <div className="animate-spin text-4xl mb-4">⏳</div>
          <h3 className="text-xl font-semibold mb-2">Starting Video Call</h3>
          <p className="text-gray-600">Please allow camera and microphone access</p>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black flex flex-col z-50">
      {/* Header */}
      <div className="bg-gray-900 p-4 flex justify-between items-center">
        <div className="text-white">
          <h3 className="text-lg font-semibold">Video Consultation</h3>
          <p className="text-sm text-gray-300">
            {service} • Duration: {formatTime(callDuration)}
          </p>
        </div>
        <button
          onClick={endCall}
          className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
        >
          End Call
        </button>
      </div>

      {/* Video Grid */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-4 p-4">
        {/* Local Video */}
        <div className="relative bg-gray-800 rounded-lg overflow-hidden">
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <div className="absolute bottom-4 left-4">
            <span className="bg-black bg-opacity-50 text-white px-2 py-1 rounded text-sm">
              You
            </span>
          </div>
          {isVideoOff && (
            <div className="absolute inset-0 bg-gray-800 flex items-center justify-center">
              <div className="text-white text-center">
                <div className="text-4xl mb-2">📹</div>
                <p>Camera Off</p>
              </div>
            </div>
          )}
        </div>

        {/* Remote Video */}
        <div className="relative bg-gray-800 rounded-lg overflow-hidden">
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            className="w-full h-full object-cover"
          />
          <div className="absolute bottom-4 left-4">
            <span className="bg-black bg-opacity-50 text-white px-2 py-1 rounded text-sm">
              Doctor
            </span>
          </div>
          {/* Placeholder when doctor hasn't joined */}
          <div className="absolute inset-0 bg-gray-800 flex items-center justify-center">
            <div className="text-white text-center">
              <div className="text-6xl mb-4">👨‍⚕️</div>
              <p className="text-lg">Waiting for doctor to join...</p>
              <p className="text-sm text-gray-300 mt-2">This may take a few moments</p>
            </div>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="bg-gray-900 p-4">
        <div className="flex justify-center space-x-4">
          <button
            onClick={toggleMute}
            className={`p-3 rounded-full ${
              isMuted ? 'bg-red-600' : 'bg-gray-600'
            } text-white hover:opacity-80`}
          >
            {isMuted ? '🔇' : '🎤'}
          </button>
          
          <button
            onClick={toggleVideo}
            className={`p-3 rounded-full ${
              isVideoOff ? 'bg-red-600' : 'bg-gray-600'
            } text-white hover:opacity-80`}
          >
            {isVideoOff ? '📹' : '📸'}
          </button>
          
          <button
            onClick={endCall}
            className="p-3 rounded-full bg-red-600 text-white hover:bg-red-700"
          >
            📞
          </button>
        </div>
        
        <div className="text-center mt-4">
          <p className="text-white text-sm">
            Call Duration: {formatTime(callDuration)}
          </p>
        </div>
      </div>
    </div>
  );
};

export default VideoCallComponent;
