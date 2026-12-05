// Older projects have no review field. Keep their existing active/inactive state.
const usableProjects = { is_active: true, approval_status: { $in: [null, "approved"] } };

function projectAccessFilter(user) {
  const scopes = [{ id: user.project_id ?? -1 }];
  if (Number(user.user_id) > 0) scopes.push({ owner_user_id: Number(user.user_id) });
  return { $or: scopes };
}

module.exports = { usableProjects, projectAccessFilter };
