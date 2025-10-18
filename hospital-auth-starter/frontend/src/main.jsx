// main.jsx - Add ReactDOM import
import React from 'react'
import ReactDOM from 'react-dom/client'  // ✅ Add this line
import App from './App.jsx'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
