import { AppError } from '../errors.js';
import * as managementRepository from '../repositories/managementRepository.js';

export function list({ q, active, page, limit, sort }) {
  const { rows, total } = managementRepository.list({ search: q, active, page, limit, sort });
  return { rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export function get(id) {
  const record = managementRepository.findById(id);
  if (!record) throw new AppError(404, `Management ${id} was not found`);
  return record;
}

export function create(input) {
  if (managementRepository.findByCode(input.code)) {
    throw new AppError(409, `Management code ${input.code} already exists`);
  }
  return managementRepository.insert(input);
}

export function update(id, changes) {
  const record = managementRepository.update(id, changes);
  if (!record) throw new AppError(404, `Management ${id} was not found`);
  return record;
}

export function remove(id) {
  if (!managementRepository.remove(id)) throw new AppError(404, `Management ${id} was not found`);
}
