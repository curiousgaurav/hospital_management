/*import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import pool from './database.js';

export function configurePassport() {
  passport.use(new GoogleStrategy({
    clientID: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    callbackURL: "/api/auth/google/callback"
  }, async (accessToken, refreshToken, profile, done) => {
    try {
      const email = profile.emails?.[0]?.value;
      const gid = profile.id;
      
      const existing = await pool.query(
        'SELECT * FROM users WHERE google_id = $1 OR email = $2 LIMIT 1',
        [gid, email]
      );
      
      if (existing.rows.length) {
        return done(null, existing.rows[0]);
      }

      const created = await pool.query(
        'INSERT INTO users (email, google_id, user_type, is_verified) VALUES ($1,$2,$3,$4) RETURNING *',
        [email, gid, 'patient', true]
      );
      
      const patientId = `PAT${Date.now()}`;
      await pool.query(
        'INSERT INTO patients (user_id, patient_id, name) VALUES ($1,$2,$3)',
        [created.rows[0].id, patientId, profile.displayName || 'Patient']
      );
      
      return done(null, created.rows[0]);
    } catch (e) {
      return done(e, null);
    }
  }));
}
  */
 const passport = require('passport');
const GoogleStrategy = require('passport-google-oauth20').Strategy;
const User = require('../models/User');

passport.use(new GoogleStrategy({
  clientID: process.env.GOOGLE_CLIENT_ID,
  clientSecret: process.env.GOOGLE_CLIENT_SECRET,
  callbackURL: `${process.env.REACT_APP_BASE_URL_SERVER}/api/auth/google/callback`
}, async (accessToken, refreshToken, profile, done) => {
  try {
    // Find user by Google email
    let user = await User.findOne({ email: profile.emails[0].value });

    // If user doesn't exist, create a new one
    if (!user) {
      user = await User.create({
        googleId: profile.id,
        email: profile.emails[0].value,
        name: profile.displayName,
        isVerified: true
      });
    }

    // Return the user in the callback
    done(null, user);
  } catch (err) {
    done(err, false);
  }
}));

