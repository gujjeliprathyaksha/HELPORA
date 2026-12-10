const mongoose = require('mongoose');
const Assessment = require('../models/Assessment');
const AssessmentAttempt = require('../models/AssessmentAttempt');
const User = require('../models/User');
const { workspaceOwnerFilter } = require('../utils/workspace');

const publicQuestion = (question) => ({
  id: question.questionId || question.id,
  prompt: question.prompt,
  options: question.options,
  skill: question.skill,
});

function publicAttempt(attempt) {
  const submitted = attempt.status === 'submitted';
  return {
    id: attempt.id,
    assessmentId: attempt.assessmentId,
    title: attempt.assessmentTitle,
    durationMinutes: attempt.durationMinutes,
    startedAt: attempt.startedAt,
    deadlineAt: attempt.deadlineAt,
    submittedAt: attempt.submittedAt,
    status: attempt.status,
    questions: attempt.questions.map((question) => ({
      ...publicQuestion(question),
      ...(submitted ? { correctOption: question.correctOption } : {}),
    })),
    answers: attempt.answers.map((answer) => ({ questionId: answer.questionId, selectedOption: answer.selectedOption })),
    ...(submitted ? {
      score: attempt.score,
      passed: attempt.passed,
      correctCount: attempt.correctCount,
      totalQuestions: attempt.questions.length,
      skillScores: attempt.skillScores,
    } : {}),
  };
}

function validId(id) {
  return mongoose.isValidObjectId(id);
}

async function validateAssignees(assignToAll, studentIds) {
  if (assignToAll) return null;
  if (!studentIds.length) return 'Select at least one active student or assign the assessment to all students';
  if (studentIds.some((id) => !validId(id))) return 'One or more student IDs are invalid';
  const uniqueIds = [...new Set(studentIds.map(String))];
  if (uniqueIds.length !== studentIds.length) return 'Duplicate student assignments are not allowed';
  const count = await User.countDocuments({ _id: { $in: uniqueIds }, role: 'student', isActive: true });
  if (count !== uniqueIds.length) return 'Assignments must reference active student accounts';
  return null;
}

function assessmentListItem(assessment, latestAttempt) {
  return {
    id: assessment._id,
    title: assessment.title,
    description: assessment.description,
    durationMinutes: assessment.durationMinutes,
    passingScore: assessment.passingScore,
    questionCount: assessment.questions.length,
    latestAttempt: latestAttempt ? {
      id: latestAttempt._id,
      status: latestAttempt.status,
      score: latestAttempt.score,
      passed: latestAttempt.passed,
      submittedAt: latestAttempt.submittedAt,
    } : null,
  };
}

async function listStudentAssessments(req, res) {
  const assessments = await Assessment.find({
    isActive: true,
    $or: [{ assignToAll: true }, { assignedStudentIds: req.user.id }],
  }).sort({ createdAt: -1 }).limit(100).lean();
  const assessmentIds = assessments.map((assessment) => assessment._id);
  const attempts = await AssessmentAttempt.find({
    ...workspaceOwnerFilter(req.user, 'studentId'),
    assessmentId: { $in: assessmentIds },
  }).sort({ createdAt: -1 }).lean();
  const latestAttempts = new Map();
  for (const attempt of attempts) {
    if (!latestAttempts.has(String(attempt.assessmentId))) latestAttempts.set(String(attempt.assessmentId), attempt);
  }
  return res.json({
    items: assessments.map((assessment) => assessmentListItem(
      assessment,
      latestAttempts.get(String(assessment._id)),
    )),
  });
}

async function listStudentAttempts(req, res) {
  const attempts = await AssessmentAttempt.find(workspaceOwnerFilter(req.user, 'studentId'))
    .sort({ createdAt: -1 })
    .limit(100)
    .select('assessmentId assessmentTitle status startedAt deadlineAt submittedAt score passed correctCount skillScores questions')
    .lean();
  return res.json({
    items: attempts.map((attempt) => ({
      id: attempt._id,
      assessmentId: attempt.assessmentId,
      title: attempt.assessmentTitle,
      status: attempt.status,
      startedAt: attempt.startedAt,
      deadlineAt: attempt.deadlineAt,
      submittedAt: attempt.submittedAt,
      ...(attempt.status === 'submitted' ? {
        score: attempt.score,
        passed: attempt.passed,
        correctCount: attempt.correctCount,
        totalQuestions: attempt.questions.length,
        skillScores: attempt.skillScores,
      } : {}),
    })),
  });
}

async function adminList(req, res) {
  const assessments = await Assessment.find({}).sort({ createdAt: -1 }).limit(100).lean();
  const attemptCounts = await AssessmentAttempt.aggregate([
    { $match: { assessmentId: { $in: assessments.map((assessment) => assessment._id) } } },
    { $group: { _id: '$assessmentId', attempts: { $sum: 1 }, submitted: { $sum: { $cond: [{ $eq: ['$status', 'submitted'] }, 1, 0] } }, averageScore: { $avg: '$score' } } },
  ]);
  const stats = new Map(attemptCounts.map((entry) => [String(entry._id), entry]));
  return res.json({
    items: assessments.map((assessment) => {
      const aggregate = stats.get(String(assessment._id)) || {};
      return {
        id: assessment._id,
        title: assessment.title,
        description: assessment.description,
        durationMinutes: assessment.durationMinutes,
        passingScore: assessment.passingScore,
        questionCount: assessment.questions.length,
        assignToAll: assessment.assignToAll,
        assignedStudentIds: assessment.assignedStudentIds,
        questions: assessment.questions.map((question) => ({
          id: question.id,
          prompt: question.prompt,
          options: question.options,
          correctOption: question.correctOption,
          skill: question.skill,
        })),
        isActive: assessment.isActive,
        attempts: aggregate.attempts || 0,
        submitted: aggregate.submitted || 0,
        averageScore: aggregate.averageScore == null ? null : Math.round(aggregate.averageScore),
        createdAt: assessment.createdAt,
      };
    }),
  });
}

async function adminCreate(req, res) {
  const assigneeError = await validateAssignees(req.body.assignToAll, req.body.assignedStudentIds);
  if (assigneeError) return res.status(400).json({ message: assigneeError });
  if (req.body.questions.some((question) => question.correctOption >= question.options.length)) {
    return res.status(400).json({ message: 'Each correct answer must match an available option' });
  }
  const assessment = await Assessment.create({ ...req.body, createdBy: req.user.id });
  return res.status(201).json({ assessment: { id: assessment.id, title: assessment.title, isActive: assessment.isActive } });
}

async function adminUpdate(req, res) {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid assessment ID' });
  const assigneeError = await validateAssignees(req.body.assignToAll, req.body.assignedStudentIds);
  if (assigneeError) return res.status(400).json({ message: assigneeError });
  if (req.body.questions.some((question) => question.correctOption >= question.options.length)) {
    return res.status(400).json({ message: 'Each correct answer must match an available option' });
  }
  const assessment = await Assessment.findById(req.params.id);
  if (!assessment) return res.status(404).json({ message: 'Assessment not found' });
  Object.assign(assessment, req.body, { updatedBy: req.user.id });
  await assessment.save();
  return res.json({ assessment: { id: assessment.id, title: assessment.title, isActive: assessment.isActive } });
}

async function adminResults(req, res) {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid assessment ID' });
  const assessment = await Assessment.findById(req.params.id).select('title').lean();
  if (!assessment) return res.status(404).json({ message: 'Assessment not found' });
  const attempts = await AssessmentAttempt.find({ assessmentId: req.params.id })
    .sort({ createdAt: -1 })
    .limit(500)
    .populate('studentId', 'name email')
    .select('studentId status startedAt submittedAt score passed correctCount skillScores questions')
    .lean();
  return res.json({
    title: assessment.title,
    items: attempts.map((attempt) => ({
      id: attempt._id,
      student: attempt.studentId ? { id: attempt.studentId._id, name: attempt.studentId.name, email: attempt.studentId.email } : null,
      status: attempt.status,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      score: attempt.score,
      passed: attempt.passed,
      correctCount: attempt.correctCount,
      totalQuestions: attempt.questions.length,
      skillScores: attempt.skillScores,
    })),
  });
}

async function startAttempt(req, res) {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid assessment ID' });
  const assessment = await Assessment.findOne({
    _id: req.params.id,
    isActive: true,
    $or: [{ assignToAll: true }, { assignedStudentIds: req.user.id }],
  });
  if (!assessment) return res.status(404).json({ message: 'Assessment is unavailable' });
  const startedAt = new Date();
  const attempt = await AssessmentAttempt.create({
    assessmentId: assessment.id,
    studentId: req.user.id,
    ...(req.user.workspaceId ? { workspaceId: req.user.workspaceId } : {}),
    assessmentTitle: assessment.title,
    durationMinutes: assessment.durationMinutes,
    passingScore: assessment.passingScore,
    startedAt,
    deadlineAt: new Date(startedAt.getTime() + assessment.durationMinutes * 60 * 1000),
    questions: assessment.questions.map((question) => ({
      questionId: question.id,
      prompt: question.prompt,
      options: question.options,
      correctOption: question.correctOption,
      skill: question.skill,
    })),
  });
  return res.status(201).json({ attempt: publicAttempt(attempt) });
}

async function submitAttempt(attempt) {
  if (attempt.status === 'submitted') return attempt;
  const answerMap = new Map(attempt.answers.map((answer) => [answer.questionId, answer.selectedOption]));
  const skills = new Map();
  let correctCount = 0;
  for (const question of attempt.questions) {
    const selected = answerMap.get(question.questionId);
    const correct = selected === question.correctOption;
    if (correct) correctCount += 1;
    if (question.skill) {
      const current = skills.get(question.skill) || { correct: 0, total: 0 };
      current.total += 1;
      if (correct) current.correct += 1;
      skills.set(question.skill, current);
    }
  }
  const score = Math.round((correctCount / attempt.questions.length) * 100);
  attempt.status = 'submitted';
  attempt.submittedAt = new Date();
  attempt.correctCount = correctCount;
  attempt.score = score;
  attempt.passed = score >= attempt.passingScore;
  attempt.skillScores = [...skills.entries()].map(([skill, result]) => ({
    skill,
    correct: result.correct,
    total: result.total,
    score: Math.round((result.correct / result.total) * 100),
  }));
  await attempt.save();
  return attempt;
}

async function getAttempt(req, res) {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid attempt ID' });
  const attempt = await AssessmentAttempt.findOne({ _id: req.params.id, studentId: req.user.id });
  if (!attempt) return res.status(404).json({ message: 'Assessment attempt not found' });
  if (attempt.status === 'in_progress' && Date.now() >= attempt.deadlineAt.getTime()) await submitAttempt(attempt);
  return res.json({ attempt: publicAttempt(attempt) });
}

async function saveAnswer(req, res) {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid attempt ID' });
  const attempt = await AssessmentAttempt.findOne({ _id: req.params.id, studentId: req.user.id });
  if (!attempt) return res.status(404).json({ message: 'Assessment attempt not found' });
  if (attempt.status === 'submitted') return res.status(409).json({ message: 'Submitted attempts cannot be changed' });
  if (Date.now() >= attempt.deadlineAt.getTime()) {
    await submitAttempt(attempt);
    return res.status(409).json({ message: 'Time expired; answers were submitted automatically' });
  }
  const question = attempt.questions.find((entry) => entry.questionId === req.body.questionId);
  if (!question) return res.status(400).json({ message: 'Question does not belong to this attempt' });
  if (req.body.selectedOption >= question.options.length) return res.status(400).json({ message: 'Selected option is unavailable' });
  const existing = attempt.answers.find((answer) => answer.questionId === question.questionId);
  if (existing) existing.selectedOption = req.body.selectedOption;
  else attempt.answers.push({ questionId: question.questionId, selectedOption: req.body.selectedOption });
  await attempt.save();
  return res.json({ attempt: publicAttempt(attempt) });
}

async function finishAttempt(req, res) {
  if (!validId(req.params.id)) return res.status(400).json({ message: 'Invalid attempt ID' });
  const attempt = await AssessmentAttempt.findOne({ _id: req.params.id, studentId: req.user.id });
  if (!attempt) return res.status(404).json({ message: 'Assessment attempt not found' });
  await submitAttempt(attempt);
  return res.json({ attempt: publicAttempt(attempt) });
}

module.exports = {
  adminCreate,
  adminList,
  adminResults,
  adminUpdate,
  finishAttempt,
  getAttempt,
  listStudentAssessments,
  listStudentAttempts,
  saveAnswer,
  startAttempt,
};
