import { Schema, model, type Document, type Types } from 'mongoose';

export interface IPermission extends Document {
  _id: Types.ObjectId;
  key: string;
  module: string;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const permissionSchema = new Schema<IPermission>(
  {
    key: { type: String, required: true, unique: true, trim: true, index: true },
    module: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);

export const Permission = model<IPermission>('Permission', permissionSchema);
