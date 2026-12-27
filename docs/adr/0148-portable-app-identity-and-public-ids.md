# App identity outlives its login

Login retirement and account closure have different retention requirements. Pareto keeps the existing Profile UUID as the permanent app identity and resolves Supabase Auth sessions through an issuer-and-subject binding. Public selectors use a type prefix and the same UUID so URLs and Edge contracts identify each resource type while preserving existing UUID links and indexed database keys.
