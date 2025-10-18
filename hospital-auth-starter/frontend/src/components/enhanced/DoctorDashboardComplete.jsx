import React, { useState, useEffect, useRef } from 'react';
import io from 'socket.io-client';

const DoctorDashboardComplete = () => {
  const [stats, setStats] = useState(null);
  const [chatRooms, setChatRooms] = useState([]);
  const [activeChat, setActiveChat] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [activeTab, setActiveTab] = useState('overview');
  const [isVideoCallActive, setIsVideoCallActive] = useState(false);
  const [currentVideoRoom, setCurrentVideoRoom] = useState(null);
  const [loading, setLoading] = useState(true);
  
  const socketRef = useRef();
  const localVideoRef = useRef();
  const remoteVideoRef = useRef();
  const peerConnectionRef = useRef();

  useEffect(() => {
    // Initialize Socket.IO
    socketRef.current = io(import.meta.env.VITE_API_URL || 'http://localhost:5000');
    
    // Socket event listeners
    socketRef.current.on('receive-message', (data) => {
      setMessages(prev => [...prev, data]);
    });

    socketRef.current.on('incoming-video-call', (data) => {
      handleIncomingVideoCall(data);
    });

    fetchDashboardData();
    fetchChatRooms();

    return () => {
      socketRef.current.disconnect();
    };
  }, []);

  const fetchDashboardData = async () => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/doctor/dashboard-stats`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });

      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Error fetching dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchChatRooms = async () => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/doctor/chat-rooms`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });

      if (response.ok) {
        const data = await response.json();
        setChatRooms(data.chatRooms);
      }
    } catch (error) {
      console.error('Error fetching chat rooms:', error);
    }
  };

  const fetchMessages = async (roomId) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/doctor/chat-rooms/${roomId}/messages`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('token')}` }
      });

      if (response.ok) {
        const data = await response.json();
        setMessages(data.messages);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    }
  };

  const selectChatRoom = (room) => {
    setActiveChat(room);
    setActiveTab('chat');
    socketRef.current.emit('join-chat-room', room.id);
    fetchMessages(room.id);
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !activeChat) return;

    const messageData = {
      roomId: activeChat.id,
      message: newMessage,
      sender: 'doctor',
      timestamp: new Date().toISOString()
    };

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/doctor/chat-rooms/${activeChat.id}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ message: newMessage })
      });

      if (response.ok) {
        socketRef.current.emit('send-message', messageData);
        setMessages(prev => [...prev, messageData]);
        setNewMessage('');
      }
    } catch (error) {
      console.error('Error sending message:', error);
    }
  };

  const startVideoCall = async (patientId, consultationId) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/doctor/video-call/start`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({ patientId, consultationId })
      });

      if (response.ok) {
        const data = await response.json();
        setCurrentVideoRoom(data.roomId);
        setIsVideoCallActive(true);
        setActiveTab('video-call');
        
        // Initialize WebRTC
        await initializeWebRTC(data.roomId);
        
        socketRef.current.emit('start-video-call', {
          roomId: data.roomId,
          patientId,
          doctorName: 'Dr. Current User'
        });
      }
    } catch (error) {
      console.error('Error starting video call:', error);
    }
  };

  const initializeWebRTC = async (roomId) => {
    try {
      // Get user media
      const stream = await navigator.mediaDevices.getUserMedia({ 
        video: true, 
        audio: true 
      });
      
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }

      // Create peer connection
      peerConnectionRef.current = new RTCPeerConnection({
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' }
        ]
      });

      // Add local stream to peer connection
      stream.getTracks().forEach(track => {
        peerConnectionRef.current.addTrack(track, stream);
      });

      // Handle remote stream
      peerConnectionRef.current.ontrack = (event) => {
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = event.streams[0];
        }
      };

    } catch (error) {
      console.error('Error initializing WebRTC:', error);
    }
  };

  const endVideoCall = async () => {
    setIsVideoCallActive(false);
    setCurrentVideoRoom(null);
    
    if (peerConnectionRef.current) {
      peerConnectionRef.current.close();
    }
    
    if (localVideoRef.current && localVideoRef.current.srcObject) {
      localVideoRef.current.srcObject.getTracks().forEach(track => track.stop());
    }
    
    socketRef.current.emit('end-video-call', { roomId: currentVideoRoom });
    setActiveTab('overview');
  };

  const createPrescription = async (patientId, consultationId, prescriptionData) => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL}/api/doctor/prescriptions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          patientId,
          consultationId,
          ...prescriptionData
        })
      });

      if (response.ok) {
        const data = await response.json();
        alert('Prescription created successfully!');
        return data.prescription;
      }
    } catch (error) {
      console.error('Error creating prescription:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900">Doctor Dashboard - Complete</h1>
        <p className="text-gray-600">Advanced features: Chat, Video Calls, Prescriptions & More</p>
      </div>

      {/* Enhanced Navigation */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="-mb-px flex space-x-8">
          {[
            { id: 'overview', name: 'Overview', icon: '📊' },
            { id: 'chat', name: 'Patient Chat', icon: '💬', badge: chatRooms.filter(r => r.unread_messages > 0).length },
            { id: 'video-call', name: 'Video Calls', icon: '📹' },
            { id: 'prescriptions', name: 'Prescriptions', icon: '💊' },
            { id: 'patients', name: 'My Patients', icon: '👥' },
            { id: 'analytics', name: 'Analytics', icon: '📈' }
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`py-2 px-1 border-b-2 font-medium text-sm flex items-center space-x-2 ${
                activeTab === tab.id
                  ? 'border-indigo-500 text-indigo-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <span>{tab.icon}</span>
              <span>{tab.name}</span>
              {tab.badge > 0 && (
                <span className="bg-red-500 text-white text-xs rounded-full px-2 py-1 ml-2">
                  {tab.badge}
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>

      {/* Overview Tab - Enhanced */}
      {activeTab === 'overview' && stats && (
        <div>
          {/* Stats Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-blue-500">
              <div className="flex items-center">
                <div className="p-2 bg-blue-100 rounded-md">
                  <span className="text-2xl">📅</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Total Appointments</p>
                  <p className="text-2xl font-semibold text-gray-900">{stats.totalAppointments}</p>
                  <p className="text-sm text-blue-600">+{stats.todayAppointments} today</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-green-500">
              <div className="flex items-center">
                <div className="p-2 bg-green-100 rounded-md">
                  <span className="text-2xl">👥</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Total Patients</p>
                  <p className="text-2xl font-semibold text-gray-900">{stats.totalPatients}</p>
                  <p className="text-sm text-green-600">Active cases</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-purple-500">
              <div className="flex items-center">
                <div className="p-2 bg-purple-100 rounded-md">
                  <span className="text-2xl">💰</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Monthly Revenue</p>
                  <p className="text-2xl font-semibold text-gray-900">₹{stats.monthRevenue}</p>
                  <p className="text-sm text-purple-600">This month</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow-md border-l-4 border-yellow-500">
              <div className="flex items-center">
                <div className="p-2 bg-yellow-100 rounded-md">
                  <span className="text-2xl">💬</span>
                </div>
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Active Chats</p>
                  <p className="text-2xl font-semibold text-gray-900">{chatRooms.length}</p>
                  <p className="text-sm text-yellow-600">Online patients</p>
                </div>
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="bg-white rounded-lg shadow-md p-6 mb-8">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Quick Actions</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <button
                onClick={() => setActiveTab('chat')}
                className="p-4 bg-blue-50 rounded-lg hover:bg-blue-100 text-center"
              >
                <span className="text-2xl block mb-2">💬</span>
                <span className="font-medium">Start Chat</span>
                <p className="text-sm text-gray-600">Message patients</p>
              </button>
              
              <button
                onClick={() => setActiveTab('video-call')}
                className="p-4 bg-green-50 rounded-lg hover:bg-green-100 text-center"
              >
                <span className="text-2xl block mb-2">📹</span>
                <span className="font-medium">Video Call</span>
                <p className="text-sm text-gray-600">Start consultation</p>
              </button>
              
              <button
                onClick={() => setActiveTab('prescriptions')}
                className="p-4 bg-purple-50 rounded-lg hover:bg-purple-100 text-center"
              >
                <span className="text-2xl block mb-2">💊</span>
                <span className="font-medium">Prescriptions</span>
                <p className="text-sm text-gray-600">Manage medications</p>
              </button>
            </div>
          </div>

          {/* Upcoming Appointments */}
          <div className="bg-white rounded-lg shadow-md p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4">Upcoming Appointments</h3>
            <div className="space-y-4">
              {stats.upcomingAppointments.slice(0, 5).map((appointment) => (
                <div key={appointment.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100">
                  <div>
                    <p className="font-medium text-gray-900">{appointment.patient_name}</p>
                    <p className="text-sm text-gray-600">{appointment.consultation_type}</p>
                    <p className="text-sm text-gray-500">{appointment.appointment_date} at {appointment.appointment_time}</p>
                  </div>
                  <div className="flex space-x-2">
                    <button
                      onClick={() => selectChatRoom({
                        id: appointment.id,
                        patient_name: appointment.patient_name,
                        patient_id: appointment.patient_id
                      })}
                      className="px-3 py-1 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700"
                    >
                      💬 Chat
                    </button>
                    <button
                      onClick={() => startVideoCall(appointment.patient_id, appointment.id)}
                      className="px-3 py-1 bg-green-600 text-white rounded-md text-sm hover:bg-green-700"
                    >
                      📹 Video
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Chat Tab */}
      {activeTab === 'chat' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chat Rooms List */}
          <div className="bg-white rounded-lg shadow-md">
            <div className="p-4 border-b border-gray-200">
              <h3 className="text-lg font-semibold">Patient Chats</h3>
            </div>
            <div className="max-h-96 overflow-y-auto">
              {chatRooms.map((room) => (
                <div
                  key={room.id}
                  onClick={() => selectChatRoom(room)}
                  className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 ${
                    activeChat?.id === room.id ? 'bg-blue-50 border-blue-200' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-medium text-gray-900">{room.patient_name}</p>
                      <p className="text-sm text-gray-600">{room.consultation_type}</p>
                    </div>
                    {room.unread_messages > 0 && (
                      <span className="bg-red-500 text-white text-xs rounded-full px-2 py-1">
                        {room.unread_messages}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Chat Messages */}
          <div className="lg:col-span-2 bg-white rounded-lg shadow-md flex flex-col">
            {activeChat ? (
              <>
                <div className="p-4 border-b border-gray-200">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-lg font-semibold">{activeChat.patient_name}</h3>
                      <p className="text-sm text-gray-600">Online now</p>
                    </div>
                    <button
                      onClick={() => startVideoCall(activeChat.patient_id, activeChat.id)}
                      className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                    >
                      📹 Video Call
                    </button>
                  </div>
                </div>

                {/* Messages Area */}
                <div className="flex-1 p-4 max-h-96 overflow-y-auto">
                  <div className="space-y-4">
                    {messages.map((message, index) => (
                      <div
                        key={index}
                        className={`flex ${message.sender === 'doctor' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${
                            message.sender === 'doctor'
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-200 text-gray-900'
                          }`}
                        >
                          <p>{message.message}</p>
                          <p className="text-xs mt-1 opacity-75">
                            {new Date(message.timestamp).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Message Input */}
                <div className="p-4 border-t border-gray-200">
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={newMessage}
                      onChange={(e) => setNewMessage(e.target.value)}
                      placeholder="Type your message..."
                      className="flex-1 p-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500"
                      onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                    />
                    <button
                      onClick={sendMessage}
                      className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      Send
                    </button>
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-gray-500">
                Select a patient to start chatting
              </div>
            )}
          </div>
        </div>
      )}

      {/* Video Call Tab */}
      {activeTab === 'video-call' && (
        <div className="bg-white rounded-lg shadow-md p-6">
          {isVideoCallActive ? (
            <div>
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">Video Consultation</h3>
                <button
                  onClick={endVideoCall}
                  className="px-4 py-2 bg-red-600 text-white rounded-md hover:bg-red-700"
                >
                  End Call
                </button>
              </div>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Local Video */}
                <div className="relative">
                  <video
                    ref={localVideoRef}
                    autoPlay
                    muted
                    className="w-full h-64 bg-gray-800 rounded-lg"
                  />
                  <p className="absolute bottom-2 left-2 text-white bg-black bg-opacity-50 px-2 py-1 rounded">
                    You
                  </p>
                </div>

                {/* Remote Video */}
                <div className="relative">
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    className="w-full h-64 bg-gray-800 rounded-lg"
                  />
                  <p className="absolute bottom-2 left-2 text-white bg-black bg-opacity-50 px-2 py-1 rounded">
                    Patient
                  </p>
                </div>
              </div>

              {/* Call Controls */}
              <div className="flex justify-center space-x-4 mt-4">
                <button className="p-3 bg-gray-600 text-white rounded-full hover:bg-gray-700">
                  🎤 Mute
                </button>
                <button className="p-3 bg-gray-600 text-white rounded-full hover:bg-gray-700">
                  📹 Camera
                </button>
                <button className="p-3 bg-gray-600 text-white rounded-full hover:bg-gray-700">
                  🖥️ Screen
                </button>
                <button
                  onClick={endVideoCall}
                  className="p-3 bg-red-600 text-white rounded-full hover:bg-red-700"
                >
                  📞 End
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <span className="text-6xl block mb-4">📹</span>
              <h3 className="text-xl font-semibold mb-2">No Active Video Call</h3>
              <p className="text-gray-600 mb-6">Start a video consultation with a patient from their chat or appointment.</p>
              
              <div className="bg-gray-50 rounded-lg p-6">
                <h4 className="font-semibold mb-4">Available for Video Consultation:</h4>
                <div className="space-y-2">
                  {stats?.upcomingAppointments.slice(0, 3).map((appointment) => (
                    <div key={appointment.id} className="flex items-center justify-between p-3 bg-white rounded-md">
                      <div>
                        <p className="font-medium">{appointment.patient_name}</p>
                        <p className="text-sm text-gray-600">{appointment.appointment_time}</p>
                      </div>
                      <button
                        onClick={() => startVideoCall(appointment.patient_id, appointment.id)}
                        className="px-3 py-1 bg-green-600 text-white rounded-md text-sm hover:bg-green-700"
                      >
                        Start Call
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Prescriptions Tab */}
      {activeTab === 'prescriptions' && (
        <div className="bg-white rounded-lg shadow-md p-6">
          <div className="flex justify-between items-center mb-6">
            <h3 className="text-lg font-semibold">Digital Prescriptions</h3>
            <button className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700">
              + New Prescription
            </button>
          </div>

          <div className="bg-gray-50 rounded-lg p-6">
            <h4 className="font-semibold mb-4">Create New Prescription</h4>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Patient</label>
                <select className="w-full p-2 border border-gray-300 rounded-md">
                  <option>Select Patient...</option>
                  {stats?.upcomingAppointments.map(apt => (
                    <option key={apt.id} value={apt.patient_id}>{apt.patient_name}</option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Consultation</label>
                <select className="w-full p-2 border border-gray-300 rounded-md">
                  <option>Select Consultation...</option>
                </select>
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Medications</label>
              <div className="space-y-2">
                <div className="flex space-x-2">
                  <input
                    type="text"
                    placeholder="Medicine name"
                    className="flex-1 p-2 border border-gray-300 rounded-md"
                  />
                  <input
                    type="text"
                    placeholder="Dosage"
                    className="w-32 p-2 border border-gray-300 rounded-md"
                  />
                  <input
                    type="text"
                    placeholder="Frequency"
                    className="w-32 p-2 border border-gray-300 rounded-md"
                  />
                  <button className="px-3 py-2 bg-green-600 text-white rounded-md hover:bg-green-700">
                    + Add
                  </button>
                </div>
              </div>
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-gray-700 mb-2">Instructions</label>
              <textarea
                rows={3}
                className="w-full p-2 border border-gray-300 rounded-md"
                placeholder="Patient instructions and notes..."
              />
            </div>

            <div className="flex space-x-2">
              <button className="px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700">
                Create Prescription
              </button>
              <button className="px-4 py-2 bg-gray-300 text-gray-700 rounded-md hover:bg-gray-400">
                Save as Draft
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DoctorDashboardComplete;
