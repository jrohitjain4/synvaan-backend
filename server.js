const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 5001;
const SERVICES_FILE = path.join(__dirname, 'data', 'services.json');
const ENQUIRIES_FILE = path.join(__dirname, 'data', 'enquiries.json');

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@synvaan.com';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Synvaan@2026';
const activeTokens = new Set();

app.use(cors());
app.use(express.json());

function readJson(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    return [];
  }
}

function writeJson(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorized. Please log in.' });
  }
  req.adminToken = token;
  next();
}

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Synvaan backend is running' });
});

// ==================== ADMIN AUTH ====================

app.post('/api/admin/login', (req, res) => {
  const { email, password } = req.body || {};
  if (
    typeof email === 'string' &&
    typeof password === 'string' &&
    email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
    password === ADMIN_PASSWORD
  ) {
    const token = crypto.randomBytes(32).toString('hex');
    activeTokens.add(token);
    return res.json({
      token,
      admin: { email: ADMIN_EMAIL, name: 'Synvaan Admin' },
    });
  }
  return res.status(401).json({ error: 'Invalid email or password' });
});

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ admin: { email: ADMIN_EMAIL, name: 'Synvaan Admin' } });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  activeTokens.delete(req.adminToken);
  res.json({ message: 'Logged out successfully' });
});

// ==================== SERVICES & PRODUCTS ====================

// Public: website-react fetches services
app.get('/api/services', (req, res) => {
  res.json(readJson(SERVICES_FILE));
});

// Protected: Admin adds service/product
app.post('/api/services', requireAdmin, (req, res) => {
  const { title, category, icon, description, linkText, linkUrl } = req.body;
  if (!title || !description) {
    return res.status(400).json({ error: 'Title and description are required' });
  }

  const services = readJson(SERVICES_FILE);
  const newItem = {
    id: Date.now().toString(),
    title: title.trim(),
    category: category || 'Service',
    icon: icon || 'sparkles',
    description: description.trim(),
    linkText: (linkText || 'Get in Touch').trim(),
    linkUrl: (linkUrl || '#contact').trim(),
  };

  services.push(newItem);
  writeJson(SERVICES_FILE, services);
  res.status(201).json(newItem);
});

// Protected: Admin updates service/product
app.put('/api/services/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { title, category, icon, description, linkText, linkUrl } = req.body;

  const services = readJson(SERVICES_FILE);
  const index = services.findIndex((item) => item.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Service not found' });
  }

  services[index] = {
    ...services[index],
    title: title !== undefined ? title.trim() : services[index].title,
    category: category !== undefined ? category : services[index].category,
    icon: icon !== undefined ? icon : services[index].icon,
    description: description !== undefined ? description.trim() : services[index].description,
    linkText: linkText !== undefined ? linkText.trim() : services[index].linkText,
    linkUrl: linkUrl !== undefined ? linkUrl.trim() : services[index].linkUrl,
  };

  writeJson(SERVICES_FILE, services);
  res.json(services[index]);
});

// Protected: Admin deletes service/product
app.delete('/api/services/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const services = readJson(SERVICES_FILE);
  const filtered = services.filter((item) => item.id !== id);

  if (filtered.length === services.length) {
    return res.status(404).json({ error: 'Service not found' });
  }

  writeJson(SERVICES_FILE, filtered);
  res.json({ message: 'Deleted successfully', id });
});

// ==================== ENQUIRIES ====================

// Protected: Admin views enquiries
app.get('/api/enquiries', requireAdmin, (req, res) => {
  const enquiries = readJson(ENQUIRIES_FILE);
  res.json(enquiries);
});

// Public: website-react submits enquiry
app.post('/api/enquiries', (req, res) => {
  const { name, email, service, description } = req.body;
  if (!name || !email || !service) {
    return res.status(400).json({ error: 'Name, email, and service are required' });
  }

  const enquiries = readJson(ENQUIRIES_FILE);
  const newEnquiry = {
    id: Date.now().toString(),
    name: name.trim(),
    email: email.trim(),
    service: service.trim(),
    description: (description || '').trim(),
    status: 'New',
    createdAt: new Date().toISOString(),
  };

  enquiries.unshift(newEnquiry);
  writeJson(ENQUIRIES_FILE, enquiries);
  res.status(201).json(newEnquiry);
});

// Protected: Admin updates enquiry status
app.patch('/api/enquiries/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const enquiries = readJson(ENQUIRIES_FILE);
  const index = enquiries.findIndex((item) => item.id === id);

  if (index === -1) {
    return res.status(404).json({ error: 'Enquiry not found' });
  }

  enquiries[index] = {
    ...enquiries[index],
    status: status || enquiries[index].status,
  };

  writeJson(ENQUIRIES_FILE, enquiries);
  res.json(enquiries[index]);
});

// Protected: Admin deletes enquiry
app.delete('/api/enquiries/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const enquiries = readJson(ENQUIRIES_FILE);
  const filtered = enquiries.filter((item) => item.id !== id);

  if (filtered.length === enquiries.length) {
    return res.status(404).json({ error: 'Enquiry not found' });
  }

  writeJson(ENQUIRIES_FILE, filtered);
  res.json({ message: 'Enquiry deleted', id });
});

app.listen(PORT, () => {
  console.log(`Synvaan Backend API running on http://localhost:${PORT}`);
});
