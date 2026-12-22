import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { AppError } from '../../middleware/errorHandler.js';
import * as defaultRepo from './auth.repository.js';

function normalizePhone(phone) {
  const digits = phone.replace(/\s+/g, '');
  return digits.startsWith('+91') ? digits : `+91${digits}`;
}

function toSafeUser(user) {
  if (!user) return null;
  const { password_hash: _ignored, ...safe } = user;
  return safe;
}

function signToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
      name: user.name,
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );
}

/**
 * Factory allowing dependency injection of the repository in tests.
 * Other modules should import the default exported functions below.
 */
export function createAuthService(repo = defaultRepo) {
  async function register({ name, phone, email, password, role }) {
    const normalizedEmail = email.toLowerCase().trim();
    const normalizedPhone = normalizePhone(phone);

    // Self-registration is strictly limited to customer or vendor
    if (role !== 'customer' && role !== 'vendor') {
      throw new AppError(400, 'Please choose customer or vendor account type.');
    }

    const existingEmail = await repo.findByEmail(normalizedEmail);
    if (existingEmail) {
      throw new AppError(409, 'An account with this email already exists.');
    }

    const existingPhone = await repo.findByPhone(normalizedPhone);
    if (existingPhone) {
      throw new AppError(409, 'An account with this phone number already exists.');
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await repo.createUser({
      name: name.trim(),
      phone: normalizedPhone,
      email: normalizedEmail,
      passwordHash,
      role,
    });

    const safeUser = toSafeUser(user);
    return { token: signToken(safeUser), user: safeUser };
  }

  async function login({ email, password }) {
    const normalizedEmail = email.toLowerCase().trim();
    const user = await repo.findByEmail(normalizedEmail);

    if (!user) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const matches = await bcrypt.compare(password, user.password_hash);
    if (!matches) {
      throw new AppError(401, 'Invalid email or password.');
    }

    const safeUser = toSafeUser(user);
    return { token: signToken(safeUser), user: safeUser };
  }

  async function getUserById(id, client) {
    const user = await repo.findById(id, client);
    if (!user) {
      throw new AppError(404, 'User not found.');
    }
    return toSafeUser(user);
  }

  async function updateProfile(id, { name, phone }) {
    const updates = {};
    if (name !== undefined) updates.name = name.trim();
    if (phone !== undefined) {
      const normalizedPhone = normalizePhone(phone);
      const existing = await repo.findByPhone(normalizedPhone);
      if (existing && existing.id !== id) {
        throw new AppError(409, 'This phone number is already in use.');
      }
      updates.phone = normalizedPhone;
    }

    const updated = await repo.updateUser(id, updates);
    if (!updated) {
      throw new AppError(404, 'User not found.');
    }
    return toSafeUser(updated);
  }

  async function listUsers() {
    const users = await repo.listUsers();
    return users.map(toSafeUser);
  }

  return {
    register,
    login,
    getUserById,
    updateProfile,
    listUsers,
  };
}

export const authService = createAuthService();
export const { register, login, getUserById, updateProfile, listUsers } =
  authService;
