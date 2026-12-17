import { SupabaseRepository } from './SupabaseRepository.js';

const collections = ['problems', 'goals', 'projects', 'internships'];

export function createSupabaseRepositoryFactory() {
  return (client, userId) => Object.fromEntries(collections.map((collection) => [
    collection,
    new SupabaseRepository({ client, userId, collection }),
  ]));
}