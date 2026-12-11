export function registerFamilyRoutes(app, family) {
  app.get("/api/people", (_req, res) => res.json(family.list()));
  function save(req, res) {
    const result = family.save(req.body ?? {}, req.params.id);
    res
      .status(result.error ? result.status || 400 : req.params.id ? 200 : 201)
      .json(result);
  }
  app.post("/api/people", save);
  app.patch("/api/people/:id", save);
}
