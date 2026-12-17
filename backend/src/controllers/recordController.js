export function createRecordController(collection) {
  return {
    async list(request, response) {
      if (request.query.limit !== undefined || request.query.offset !== undefined) {
        const page = await request.services.record.listPage(collection, request.query);
        response.json({ success: true, data: page });
        return;
      }
      const items = await request.services.record.list(collection, request.query);
      response.json({ success: true, data: { items, count: items.length } });
    },
    async capabilities(request, response) {
      const capabilities = await request.services.record.getCapabilities(collection);
      response.json({ success: true, data: capabilities });
    },
    async get(request, response) {
      const item = await request.services.record.get(collection, request.params.id);
      response.json({ success: true, data: item });
    },
    async create(request, response) {
      const item = await request.services.record.create(collection, request.validatedRecord);
      response.status(201).json({ success: true, data: item });
    },
    async update(request, response) {
      const item = await request.services.record.update(collection, request.params.id, request.validatedRecord);
      response.json({ success: true, data: item });
    },
    async remove(request, response) {
      const item = await request.services.record.delete(collection, request.params.id);
      response.json({ success: true, data: { id: item.id, deleted: true } });
    },
  };
}