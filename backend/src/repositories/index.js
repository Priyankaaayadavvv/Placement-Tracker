import { InMemoryRepository } from './InMemoryRepository.js';

export function createRepositories() {
  return {
    problems: new InMemoryRepository(),
    goals: new InMemoryRepository(),
    projects: new InMemoryRepository(),
    internships: new InMemoryRepository(),
  };
}

export function createInMemoryRepositoryFactory() {
  const repositoriesByUser = new Map();
  return (_client, userId) => {
    if (!repositoriesByUser.has(userId)) repositoriesByUser.set(userId, createRepositories());
    return repositoriesByUser.get(userId);
  };
}