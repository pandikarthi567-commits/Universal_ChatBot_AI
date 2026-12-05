const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    id: { type: Number, unique: true, index: true },
    username: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, trim: true, lowercase: true },
    full_name: { type: String, trim: true, maxlength: 100 },
    profile_phone: { type: String, trim: true, maxlength: 32 },
    bio: { type: String, trim: true, maxlength: 500 },
    email_verified_at: { type: Date, default: null },
    google_sub: { type: String, unique: true, sparse: true },
    password_hash: { type: String, required: true },
    role: { type: String, default: "client" },
    project_id: { type: Number, default: null, index: true },
    project_permissions: {
      project_id: Number,
      edit: Boolean,
      delete: Boolean,
    },

    is_active: { type: Boolean, default: true },
    created_at: { type: Date, default: Date.now },
  },
  { collection: "users" }
);

module.exports = mongoose.model("User", userSchema);

