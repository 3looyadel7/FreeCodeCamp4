// index.js — Exercise Tracker (FCC)

// Env + Core
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const path = require('path');

const app = express();

// ----- Middleware
app.use(cors());
app.use(express.urlencoded({ extended: false })); // form posts
app.use(express.json());
app.use(express.static('public'));

// ----- DB
const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) {
  console.warn('⚠️  MONGO_URI not set in .env — set it before running tests.');
}
mongoose
  .connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true })
  .then(() => console.log('✅ MongoDB connected'))
  .catch((e) => console.error('❌ MongoDB connection error:', e));

// ----- Schemas
const userSchema = new mongoose.Schema({
  username: { type: String, required: true }
});

const exerciseSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  description: { type: String, required: true },
  duration: { type: Number, required: true },
  date: { type: Date, required: true }
});

const User = mongoose.model('User', userSchema);
const Exercise = mongoose.model('Exercise', exerciseSchema);

// ----- Helpers
const isValidDate = (d) => d instanceof Date && !isNaN(d.valueOf());
const toDateString = (d) => {
  const date = d instanceof Date ? d : new Date(d);
  return isValidDate(date) ? date.toDateString() : 'Invalid Date';
}; // e.g., "Mon Jan 01 1990"

// ----- Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'views', 'index.html'));
});

// 1) Create User
//   POST /api/users  (form field: username)
//   -> { username, _id }
app.post('/api/users', async (req, res) => {
  try {
    const { username } = req.body;
    const user = await User.create({ username });
    res.json({ username: user.username, _id: user._id });
  } catch (err) {
    res.status(500).json({ error: 'Could not create user' });
  }
});

// 2) List Users
//   GET /api/users
//   -> [ { username, _id }, ... ]
app.get('/api/users', async (_req, res) => {
  try {
    const users = await User.find({}, 'username _id').lean();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Could not list users' });
  }
});

// 3) Add Exercise
//   POST /api/users/:_id/exercises  (fields: description, duration, date?)
//   If no date provided -> use current date
//   -> { username, description, duration, date, _id }
app.post('/api/users/:_id/exercises', async (req, res) => {
  try {
    const { _id } = req.params;
    const { description, duration, date } = req.body;

    const user = await User.findById(_id).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const exerciseDate = date ? new Date(date) : new Date();
    if (!isValidDate(exerciseDate)) return res.json({ error: 'Invalid Date' });

    const ex = await Exercise.create({
      userId: _id,
      description,
      duration: Number(duration),
      date: exerciseDate
    });

    console.log('===== EXERCISE CREATED =====');
    console.log('ex.date:', ex.date);
    console.log('ex.date type:', typeof ex.date);
    console.log('ex.date instanceof Date:', ex.date instanceof Date);
    const responseDateStr = ex.date.toDateString();
    console.log('responseDateStr:', responseDateStr);
    console.log('responseDateStr type:', typeof responseDateStr);
    console.log('============================');

    res.json({
      username: user.username,
      description: ex.description,
      duration: ex.duration,
      date: responseDateStr,
      _id: user._id
    });
  } catch (err) {
    res.status(500).json({ error: 'Could not add exercise' });
  }
});

// 4) Get Logs
//   GET /api/users/:_id/logs?from=yyyy-mm-dd&to=yyyy-mm-dd&limit=integer
//   -> { username, count, _id, log: [ { description, duration, date } ] }
app.get('/api/users/:_id/logs', async (req, res) => {
  try {
    const { _id } = req.params;
    const { from, to, limit } = req.query;

    const user = await User.findById(_id).lean();
    if (!user) return res.status(404).json({ error: 'User not found' });

    const q = { userId: _id };
    const dateFilter = {};

    if (from) {
      const fromDate = new Date(from);
      if (isValidDate(fromDate)) dateFilter.$gte = fromDate;
    }
    if (to) {
      const toDate = new Date(to);
      if (isValidDate(toDate)) dateFilter.$lte = toDate;
    }
    if (Object.keys(dateFilter).length) q.date = dateFilter;

    let query = Exercise.find(q)
      .select('description duration date -_id')
      .sort({ date: 1 });

    const lim = parseInt(limit, 10);
    if (!isNaN(lim) && lim > 0) query = query.limit(lim);

    const docs = await query.lean();

    console.log('===== LOG DEBUG =====');
    console.log('Raw docs from DB:', JSON.stringify(docs, null, 2));

    const log = docs.map((d) => {
      const dateObj = new Date(d.date);
      const dateStr = dateObj.toDateString();
      
      console.log('Processing exercise:');
      console.log('  d.date:', d.date);
      console.log('  d.date type:', typeof d.date);
      console.log('  dateObj:', dateObj);
      console.log('  dateStr:', dateStr);
      console.log('  dateStr type:', typeof dateStr);
      
      return {
        description: d.description,
        duration: d.duration,
        date: dateStr
      };
    });

    console.log('Final log array:', JSON.stringify(log, null, 2));
    console.log('=====================');

    res.json({
      username: user.username,
      count: log.length,
      _id: user._id,
      log
    });
  } catch (err) {
    res.status(500).json({ error: 'Could not get logs' });
  }
});

// ----- Start
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Listening on port ${PORT}`));
