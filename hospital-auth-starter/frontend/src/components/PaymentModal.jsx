
/**import React, { useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY);

const CheckoutForm = ({ service, onClose, onSuccess }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  // Remove this state or keep it but don't use it to show the success message
  const [paymentCompleted, setPaymentCompleted] = useState(false);
  const [error, setError] = useState('');
  const handlePayment = async (e) => {
    e.preventDefault();
    
    if (!stripe || !elements || processing || paymentCompleted) {
      return;
    }

    setProcessing(true);
    setError('');

    try {
      const paymentData = {
        appointmentRequestId: 2, // Your approved appointment ID
        amount: service.price,
        consultationType: service.name.toLowerCase().includes('video') ? 'video' : 'chat',
        doctorId: 6,
        description: `Payment for ${service.name}`
      };

      // Create payment intent
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/payments/create-payment-intent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify(paymentData)
      });

      if (!response.ok) {
        const errorData = await response.text();
        const errorJson = JSON.parse(errorData);
        throw new Error(errorJson.error || 'Payment creation failed');
      }

      const { clientSecret } = await response.json();

      // Confirm payment with Stripe
      const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: elements.getElement(CardElement),
          billing_details: {
            name: 'Patient Name',
          },
        },
      });

      if (stripeError) {
        setError(stripeError.message);
      } else if (paymentIntent.status === 'succeeded') {
        setPaymentCompleted(true);
        
        // Confirm payment on backend
        await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/payments/confirm-payment`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`
          },
          body: JSON.stringify({
            paymentIntentId: paymentIntent.id
          })
        });

        // Pass success data
        onSuccess({
          paymentId: paymentIntent.id,
          amount: service.price,
          service: service.name,
          appointmentId: 2,
          doctorId: 6
        });
        onClose();
      }

    } catch (error) {
      console.error('Payment error:', error);
      setError(error.message || 'Payment failed. Please try again.');
      setPaymentCompleted(false);
    } finally {
      setProcessing(false);
    }
  };


  // Payment form
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Complete Payment</h3>
          <button 
            onClick={onClose} 
            className="text-gray-400 hover:text-gray-600"
            disabled={processing}
          >
            ✕
          </button>
        </div>
        
        <div className="mb-6">
          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="font-medium">{service.name}</h4>
            <p className="text-sm text-gray-600">{service.duration}</p>
            <div className="text-xl font-bold text-indigo-600 mt-2">
              ₹{service.price}
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handlePayment}>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Card Details
            </label>
            <div className="p-3 border border-gray-300 rounded-md">
              <CardElement
                options={{
                  style: {
                    base: {
                      fontSize: '16px',
                      color: '#424770',
                      '::placeholder': {
                        color: '#aab7c4',
                      },
                    },
                  },
                }}
              />
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="submit"
              disabled={!stripe || processing || paymentCompleted}
              className={`w-full p-3 rounded-lg font-medium ${
                processing || !stripe || paymentCompleted
                  ? 'bg-gray-400 cursor-not-allowed' 
                  : 'bg-indigo-600 hover:bg-indigo-700'
              } text-white transition-colors`}
            >
              {processing ? (
                <span className="flex items-center justify-center">
                  <svg className="animate-spin -ml-1 mr-3 h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  Processing...
                </span>
              ) : (
                `Pay ₹${service.price}`
              )}
            </button>
            
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="w-full p-3 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>

        <div className="mt-4 text-xs text-gray-500 text-center">
          <p>🔐 Your payment is secured by Stripe</p>
          <p className="mt-1">💳 Test Mode - Use card: 4242 4242 4242 4242</p>
        </div>
      </div>
    </div>
  );
};

const PaymentModal = ({ service, onClose, onSuccess }) => {
  return (
    <Elements stripe={stripePromise}>
      <CheckoutForm service={service} onClose={onClose} onSuccess={onSuccess} />
    </Elements>
  );
};

export default PaymentModal;
import React, { useState } from 'react'; */
import React, { useState } from 'react';
import { loadStripe } from '@stripe/stripe-js';
import { useNavigate } from 'react-router-dom';
import { Elements, CardElement, useStripe, useElements } from '@stripe/react-stripe-js';
const navigate = useNavigate();

const stripePromise = loadStripe(import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY);

const CheckoutForm = ({ service, onClose, onSuccess }) => {
  const stripe = useStripe();
  const elements = useElements();
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const handlePayment = async (e) => {
    e.preventDefault();
    
    if (!stripe || !elements || processing) return;

    setProcessing(true);
    setError('');

    try {
      const paymentData = {
        appointmentRequestId: service.appointmentId || 2,
        amount: service.price,
        currency: 'inr',
        consultationType: service.name.toLowerCase().includes('video') ? 'video' : 'chat',
        doctorId: service.doctorId || 6,
        description: `Payment for ${service.name}`,
      };

      console.log('Creating payment intent with data:', paymentData);

      // Create payment intent on backend
      const response = await fetch(
        `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/payments/create-payment-intent`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`,
          },
          body: JSON.stringify(paymentData),
        }
      );

      // Safely parse response
      if (!response.ok) {
        const errorText = await response.text();
        let message = 'Payment creation failed';
        try {
          const errorJson = JSON.parse(errorText);
          message = errorJson.error || message;
        } catch {
          message = errorText || message;
        }
        throw new Error(message);
      }

      const { clientSecret } = await response.json();
      console.log('Client secret received:', clientSecret);

      // Disable input while processing
      elements.getElement(CardElement).update({ disabled: true });

      // Confirm payment with Stripe
      const { error: stripeError, paymentIntent } = await stripe.confirmCardPayment(clientSecret, {
        payment_method: {
          card: elements.getElement(CardElement),
          billing_details: {
            name: 'Patient Name',
          },
        },
      });

      if (stripeError) {
        setError(stripeError.message);
      } else if (paymentIntent.status === 'succeeded') {
        console.log('Payment succeeded:', paymentIntent.id);

        // Confirm payment on backend
        await fetch(
          `${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/payments/confirm-payment`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('token')}`,
            },
            body: JSON.stringify({ paymentIntentId: paymentIntent.id }),
          }
        );

        // Pass success info to parent
        onSuccess({
          paymentId: paymentIntent.id,
          amount: service.price,
          service: service.name,
          appointmentId: service.appointmentId || 2,
          doctorId: service.doctorId || 6,
        });
navigate(`/video-call/${service.appointmentId || 2}`);
        // Slight delay for success feedback
        setTimeout(() => onClose(), 1000);
      }
    } catch (error) {
      console.error('Payment error:', error);
      setError(error.message || 'Payment failed. Please try again.');
    } finally {
      // Re-enable card input and reset state
      const cardElement = elements.getElement(CardElement);
      if (cardElement) cardElement.update({ disabled: false });
      setProcessing(false);
    }
  };

  // Payment form UI
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-md mx-4">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold">Complete Payment</h3>
          <button 
            onClick={onClose} 
            className="text-gray-400 hover:text-gray-600"
            disabled={processing}
          >
            ✕
          </button>
        </div>
        
        <div className="mb-6">
          <div className="bg-gray-50 p-4 rounded-lg">
            <h4 className="font-medium">{service.name}</h4>
            <p className="text-sm text-gray-600">{service.duration}</p>
            <div className="text-xl font-bold text-indigo-600 mt-2">
              ₹{service.price}
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-red-700 text-sm">
            {error}
          </div>
        )}

        <form onSubmit={handlePayment}>
          <div className="mb-4">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Card Details
            </label>
            <div className="p-3 border border-gray-300 rounded-md">
              <CardElement
                options={{
                  style: {
                    base: {
                      fontSize: '16px',
                      color: '#424770',
                      '::placeholder': { color: '#aab7c4' },
                    },
                    invalid: { color: '#9e2146' },
                  },
                }}
              />
            </div>
          </div>

          <div className="space-y-3">
            <button
              type="submit"
              disabled={!stripe || processing}
              className={`w-full p-3 rounded-lg font-medium ${
                processing || !stripe
                  ? 'bg-gray-400 cursor-not-allowed' 
                  : 'bg-indigo-600 hover:bg-indigo-700'
              } text-white transition-colors`}
            >
              {processing ? (
                <span className="flex items-center justify-center">
                  <svg
                    className="animate-spin -ml-1 mr-3 h-5 w-5 text-white"
                    xmlns="http://www.w3.org/2000/svg"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 
                      5.291A7.962 7.962 0 014 12H0c0 3.042 
                      1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  Processing...
                </span>
              ) : (
                `Pay ₹${service.price}`
              )}
            </button>
            
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="w-full p-3 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>

        <div className="mt-4 text-xs text-gray-500 text-center">
          <p>🔐 Your payment is secured by Stripe</p>
          <p className="mt-1">💳 Test Mode - Use card: 4242 4242 4242 4242</p>
        </div>
      </div>
    </div>
  );
};

const PaymentModal = ({ service, onClose, onSuccess }) => {
  return (
    <Elements stripe={stripePromise}>
      <CheckoutForm service={service} onClose={onClose} onSuccess={onSuccess} />
    </Elements>
  );
};

export default PaymentModal;
