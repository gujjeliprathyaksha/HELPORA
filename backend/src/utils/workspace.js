function workspaceFields(user) {
  return user?.workspaceId ? { workspaceId: user.workspaceId } : {};
}

function workspaceOwnerFilter(user, ownerField = 'userId') {
  return {
    [ownerField]: user.id,
    ...workspaceFields(user),
  };
}

module.exports = { workspaceFields, workspaceOwnerFilter };
