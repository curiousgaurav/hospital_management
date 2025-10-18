// backend/services/chatService.js
class ChatService {
  constructor(io) {
    this.io = io;
    console.log('Chat service initialized');
  }
  
  cleanupExpiredChats() {
    console.log('Chat cleanup placeholder');
  }
}

export default ChatService;
