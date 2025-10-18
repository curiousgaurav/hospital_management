// backend/services/videoCallService.js  
class VideoCallService {
  constructor(io) {
    this.io = io;
    console.log('Video service initialized');
  }
  
  cleanupExpiredCalls() {
    console.log('Video cleanup placeholder');
  }
}

export default VideoCallService;
