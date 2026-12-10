const mongoose = require('mongoose');

const careerOpportunitySchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 180 },
  company: { type: String, required: true, trim: true, maxlength: 180 },
  type: { type: String, enum: ['internship', 'full-time', 'part-time', 'remote'], required: true, index: true },
  location: { type: String, trim: true, maxlength: 200, default: '' },
  description: { type: String, required: true, maxlength: 8000 },
  eligibility: { type: String, maxlength: 4000, default: '' },
  requiredSkills: { type: [String], default: [] },
  preferredSkills: { type: [String], default: [] },
  stipendOrSalary: { type: String, trim: true, maxlength: 200, default: '' },
  applicationUrl: { type: String, trim: true, maxlength: 2048, default: '' },
  deadline: { type: Date, default: null, index: true },
  isPublished: { type: Boolean, default: false, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

careerOpportunitySchema.index({ isPublished: 1, deadline: 1, title: 'text', company: 'text', location: 'text' });

module.exports = mongoose.models.CareerOpportunity
  || mongoose.model('CareerOpportunity', careerOpportunitySchema);
