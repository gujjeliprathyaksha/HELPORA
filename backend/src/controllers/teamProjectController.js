const mongoose = require('mongoose');
const TeamProject = require('../models/TeamProject');
const User = require('../models/User');
const Notification = require('../models/Notification');
const AuditLog = require('../models/AuditLog');

function projectMember(project, userId) {
  return project.members.find((member) => String(member.userId) === String(userId));
}

function canEdit(project, userId) {
  const member = projectMember(project, userId);
  return member && ['owner', 'admin'].includes(member.role);
}

async function listMine(req, res) {
  const projects = await TeamProject.find({
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
    $or: [{ ownerId: req.user.id }, { 'members.userId': req.user.id }],
  }).sort({ updatedAt: -1 }).lean();
  return res.json({ projects });
}

async function create(req, res) {
  const title = String(req.body.title || '').trim();
  if (title.length < 2) return res.status(400).json({ message: 'Project title is required' });
  const project = await TeamProject.create({
    ownerId: req.user.id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
    title,
    description: String(req.body.description || '').trim().slice(0, 8000),
    technologies: Array.isArray(req.body.technologies) ? req.body.technologies.slice(0, 30).map(String) : [],
    screenshots: Array.isArray(req.body.screenshots)
      ? req.body.screenshots.filter((url) => /^https?:\/\//i.test(url)).slice(0, 20)
      : [],
    repositoryUrl: /^https?:\/\//i.test(req.body.repositoryUrl || '') ? req.body.repositoryUrl : '',
    liveUrl: /^https?:\/\//i.test(req.body.liveUrl || '') ? req.body.liveUrl : '',
    progress: Math.min(100, Math.max(0, Number(req.body.progress) || 0)),
    isPublic: Boolean(req.body.isPublic),
    members: [{ userId: req.user.id, role: 'owner', joinedAt: new Date() }],
  });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'team_project_created',
    targetId: project.id,
    details: { title: project.title },
  });
  return res.status(201).json({ project });
}

async function getMine(req, res) {
  const project = await TeamProject.findOne({
    _id: req.params.id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
  }).lean();
  if (!project) return res.status(404).json({ message: 'Team project not found' });
  if (String(project.ownerId) !== req.user.id && !project.members.some((member) => String(member.userId) === req.user.id)) {
    return res.status(403).json({ message: 'You do not have access to this team project' });
  }
  return res.json({ project });
}

async function update(req, res) {
  const project = await TeamProject.findOne({ _id: req.params.id, ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}) });
  if (!project) return res.status(404).json({ message: 'Team project not found' });
  if (!canEdit(project, req.user.id)) return res.status(403).json({ message: 'Project owner or admin permission is required' });
  const allowed = ['title', 'description', 'technologies', 'screenshots', 'repositoryUrl', 'liveUrl', 'progress', 'isPublic'];
  for (const key of allowed) {
    if (req.body[key] === undefined) continue;
    if (key === 'technologies' && Array.isArray(req.body[key])) project[key] = req.body[key].slice(0, 30).map(String);
    else if (key === 'screenshots' && Array.isArray(req.body[key])) project[key] = req.body[key].filter((url) => /^https?:\/\//i.test(url)).slice(0, 20);
    else if (key === 'progress') project[key] = Math.min(100, Math.max(0, Number(req.body[key]) || 0));
    else project[key] = req.body[key];
  }
  await project.save();
  await AuditLog.create({
    actorId: req.user.id,
    action: 'team_project_updated',
    targetId: project.id,
    details: { fields: Object.keys(req.body) },
  });
  return res.json({ project });
}

async function remove(req, res) {
  const project = await TeamProject.findOne({ _id: req.params.id, ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}) });
  if (!project) return res.status(404).json({ message: 'Team project not found' });
  if (String(project.ownerId) !== req.user.id) return res.status(403).json({ message: 'Only the project owner can delete the project' });
  await TeamProject.deleteOne({ _id: project.id });
  await AuditLog.create({
    actorId: req.user.id,
    action: 'team_project_deleted',
    targetId: project.id,
    details: { title: project.title },
  });
  return res.json({ message: 'Team project deleted' });
}

async function invite(req, res) {
  const project = await TeamProject.findOne({ _id: req.params.id, ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}) });
  if (!project) return res.status(404).json({ message: 'Team project not found' });
  if (!canEdit(project, req.user.id)) return res.status(403).json({ message: 'Project owner or admin permission is required' });
  const invitee = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase(), role: 'student', isActive: true }).select('name workspaceId');
  if (!invitee) return res.status(404).json({ message: 'Registered active student not found' });
  if (String(invitee.workspaceId || '') !== String(project.workspaceId || '')) {
    return res.status(403).json({ message: 'Team project members must belong to the same workspace' });
  }
  if (project.members.some((member) => String(member.userId) === String(invitee.id))) {
    return res.status(409).json({ message: 'Student is already a team member' });
  }
  if (project.invitations.some((invitation) => String(invitation.inviteeId) === String(invitee.id) && invitation.status === 'pending')) {
    return res.status(409).json({ message: 'An invitation is already pending' });
  }
  project.invitations.push({
    inviteeId: invitee.id,
    invitedBy: req.user.id,
    role: req.body.role === 'admin' ? 'admin' : 'member',
    status: 'pending',
  });
  await project.save();
  await Notification.create({
    userId: invitee.id,
    ...(project.workspaceId ? { workspaceId: project.workspaceId } : {}),
    relatedId: project.id,
    recipientRole: 'student',
    type: 'team_project_invitation',
    title: 'Team project invitation',
    message: `${req.user.name} invited you to collaborate on ${project.title}.`,
    link: '/dashboard/team-projects',
  });
  return res.status(201).json({ invitation: project.invitations.at(-1) });
}

async function invitations(req, res) {
  const projects = await TeamProject.find({
    'invitations.inviteeId': req.user.id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
  }).sort({ updatedAt: -1 }).lean();
  const items = [];
  for (const project of projects) {
    for (const invitation of project.invitations) {
      if (String(invitation.inviteeId) === req.user.id) items.push({ projectId: project._id, projectTitle: project.title, ...invitation });
    }
  }
  return res.json({ invitations: items });
}

async function respondInvitation(req, res) {
  if (!['accepted', 'rejected'].includes(req.body.status)) return res.status(400).json({ message: 'Status must be accepted or rejected' });
  const project = await TeamProject.findOne({
    _id: req.params.projectId,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
  });
  if (!project) return res.status(404).json({ message: 'Team project not found' });
  const invitation = project.invitations.find((item) =>
    String(item.inviteeId) === req.user.id && String(item._id) === req.params.invitationId && item.status === 'pending'
  );
  if (!invitation) return res.status(404).json({ message: 'Pending invitation not found' });
  invitation.status = req.body.status;
  invitation.respondedAt = new Date();
  if (req.body.status === 'accepted') {
    project.members.push({ userId: req.user.id, role: invitation.role, joinedAt: new Date() });
  }
  await project.save();
  await Notification.create({
    userId: invitation.invitedBy,
    ...(project.workspaceId ? { workspaceId: project.workspaceId } : {}),
    relatedId: project.id,
    recipientRole: 'student',
    type: 'team_project_response',
    title: 'Team invitation response',
    message: `${req.user.name} ${req.body.status} the invitation to ${project.title}.`,
    link: '/dashboard/team-projects',
  });
  return res.json({ projectId: project.id, status: invitation.status });
}

async function changeMemberRole(req, res) {
  const project = await TeamProject.findOne({ _id: req.params.id, ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}) });
  if (!project) return res.status(404).json({ message: 'Team project not found' });
  if (String(project.ownerId) !== req.user.id) return res.status(403).json({ message: 'Only the project owner can change member roles' });
  if (!['admin', 'member'].includes(req.body.role)) return res.status(400).json({ message: 'Role must be admin or member' });
  const member = project.members.find((item) => String(item.userId) === req.params.memberId);
  if (!member || member.role === 'owner') return res.status(404).json({ message: 'Editable team member not found' });
  member.role = req.body.role;
  await project.save();
  return res.json({ project });
}

async function removeMember(req, res) {
  const project = await TeamProject.findOne({ _id: req.params.id, ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}) });
  if (!project) return res.status(404).json({ message: 'Team project not found' });
  if (String(project.ownerId) !== req.user.id) return res.status(403).json({ message: 'Only the project owner can remove members' });
  project.members = project.members.filter((member) => String(member.userId) !== req.params.memberId || member.role === 'owner');
  await project.save();
  return res.json({ project });
}

async function publicProject(req, res) {
  const project = await TeamProject.findOne({ _id: req.params.id, isPublic: true }).lean();
  if (!project) return res.status(404).json({ message: 'Public team project not found' });
  const members = await User.find({ _id: { $in: project.members.map((member) => member.userId) }, isActive: true })
    .select('name')
    .lean();
  const memberMap = new Map(members.map((member) => [String(member._id), member.name]));
  project.memberProfiles = project.members.map((member) => ({
    name: memberMap.get(String(member.userId)) || 'Student',
    role: member.role,
  }));
  return res.json({ project });
}

module.exports = {
  listMine,
  create,
  getMine,
  update,
  remove,
  invite,
  invitations,
  respondInvitation,
  changeMemberRole,
  removeMember,
  publicProject,
};
