import { Schema, model } from 'mongoose';
const permissionSchema = new Schema({
    key: { type: String, required: true, unique: true, trim: true, index: true },
    module: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
}, { timestamps: true });
export const Permission = model('Permission', permissionSchema);
