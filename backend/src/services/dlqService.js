import { AppError } from '../errors.js';
import * as dlqRepository from '../repositories/dlqRepository.js';
import { enqueue } from '../infrastructure/jobQueue.js';

export function record({ jobId, jobType, payload, error, attempts }) {
  return dlqRepository.insert({ jobId, jobType, payload, error: error.message, attempts });
}

export function list({ status, page, limit, sort }) {
  const { rows, total } = dlqRepository.list({ status, page, limit, sort });
  return { rows, total, page, limit, totalPages: Math.ceil(total / limit) };
}

export function retry(id) {
  const dead = dlqRepository.findById(id);
  if (!dead) throw new AppError(404, `Dead letter ${id} was not found`);
  enqueue(dead.job_type, JSON.parse(dead.payload));
  dlqRepository.markStatus(id, 'retried');
  return dlqRepository.findById(id);
}

export function purge(id) {
  if (!dlqRepository.remove(id)) throw new AppError(404, `Dead letter ${id} was not found`);
}
