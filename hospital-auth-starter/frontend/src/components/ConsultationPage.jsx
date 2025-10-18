import React, { useState } from 'react';
import PaymentModal from './PaymentModal';
import VideoCallComponent from './VideoCallComponent';

const ConsultationPage = () => {
  const [showPayment, setShowPayment] = useState(false);
  const [showVideoCall, setShowVideoCall] = useState(false);
  const [appointmentData, setAppointmentData] = useState(null);
  const [selectedService, setSelectedService] = useState(null);

  // Available consultation services
  const services = [
    {
      id: 1,
      name: 'Video Consultation',
      price: 500,
      duration: '30 mins',
      icon: '📹',
      description: 'Face-to-face consultation with doctor'
    },
    {
      id: 2,
      name: 'Audio Consultation',
      price: 300,
      duration: '20 mins',
      icon: '📞',
      description: 'Voice call consultation'
    },
    {
      id: 3,
      name: 'Chat Consultation',
      price: 200,
      duration: '15 mins',
      icon: '💬',
      description: 'Text-based consultation'
    }
  ];

  const handleServiceSelect = (service) => {
    setSelectedService(service);
    setShowPayment(true);
  };

  const handlePaymentSuccess = (paymentResult) => {
    console.log('✅ Payment successful:', paymentResult);
    
    // Store appointment data for video call
    setAppointmentData({
      appointmentId: paymentResult.appointmentId,
      doctorId: paymentResult.doctorId,
      paymentId: paymentResult.paymentId,
      service: paymentResult.service,
      amount: paymentResult.amount
    });
    
    // Close payment modal
    setShowPayment(false);
    
    // Start video call after short delay
    setTimeout(() => {
      setShowVideoCall(true);
    }, 1500);
  };

  const handleCloseVideoCall = () => {
    setShowVideoCall(false);
    setAppointmentData(null);
    setSelectedService(null);
  };

  return (
    <div className="min-h-screen bg-gray-50 py-12">
      <div className="max-w-4xl mx-auto px-4">
        <div className="text-center mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-4">
            Online Doctor Consultation
          </h1>
          <p className="text-gray-600">
            Connect with our experienced doctors from the comfort of your home
          </p>
        </div>

        {/* Services Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          {services.map((service) => (
            <div
              key={service.id}
              className="bg-white rounded-lg shadow-md p-6 hover:shadow-lg transition-shadow cursor-pointer"
              onClick={() => handleServiceSelect(service)}
            >
              <div className="text-center">
                <div className="text-4xl mb-4">{service.icon}</div>
                <h3 className="text-xl font-semibold mb-2">{service.name}</h3>
                <p className="text-gray-600 text-sm mb-4">{service.description}</p>
                <div className="flex justify-between items-center">
                  <span className="text-lg font-bold text-indigo-600">
                    ₹{service.price}
                  </span>
                  <span className="text-sm text-gray-500">{service.duration}</span>
                </div>
                <button className="mt-4 w-full bg-indigo-600 text-white py-2 px-4 rounded-lg hover:bg-indigo-700 transition-colors">
                  Book Now
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Features */}
        <div className="bg-white rounded-lg shadow-md p-6">
          <h2 className="text-xl font-semibold mb-4">Why Choose Online Consultation?</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="flex items-start space-x-3">
              <div className="text-green-600 text-xl">✅</div>
              <div>
                <h3 className="font-medium">Convenient & Safe</h3>
                <p className="text-sm text-gray-600">Consult from anywhere, anytime</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <div className="text-green-600 text-xl">✅</div>
              <div>
                <h3 className="font-medium">Qualified Doctors</h3>
                <p className="text-sm text-gray-600">Licensed and experienced physicians</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <div className="text-green-600 text-xl">✅</div>
              <div>
                <h3 className="font-medium">Secure Payments</h3>
                <p className="text-sm text-gray-600">Stripe-powered secure transactions</p>
              </div>
            </div>
            <div className="flex items-start space-x-3">
              <div className="text-green-600 text-xl">✅</div>
              <div>
                <h3 className="font-medium">Digital Prescriptions</h3>
                <p className="text-sm text-gray-600">Get e-prescriptions instantly</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      {showPayment && selectedService && (
        <PaymentModal
          service={selectedService}
          onClose={() => setShowPayment(false)}
          onSuccess={handlePaymentSuccess}
        />
      )}

      {/* Video Call Component */}
      {showVideoCall && appointmentData && (
        <VideoCallComponent
          appointmentId={appointmentData.appointmentId}
          doctorId={appointmentData.doctorId}
          service={appointmentData.service}
          onClose={handleCloseVideoCall}
        />
      )}
    </div>
  );
};

export default ConsultationPage;
