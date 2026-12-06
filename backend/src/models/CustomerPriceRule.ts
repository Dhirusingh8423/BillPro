import { Schema, model, type Document, type Types } from 'mongoose';

export interface ICustomerPriceRule extends Document {
  _id: Types.ObjectId;
  businessId: Types.ObjectId;
  customerId: Types.ObjectId;
  productId: Types.ObjectId;
  customPricePaise: number;
  minQty: number;
  createdAt: Date;
  updatedAt: Date;
}

const customerPriceRuleSchema = new Schema<ICustomerPriceRule>(
  {
    businessId: { type: Schema.Types.ObjectId, ref: 'Business', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    customPricePaise: { type: Number, required: true, min: 0 },
    minQty: { type: Number, default: 1, min: 1 },
  },
  { timestamps: true },
);

customerPriceRuleSchema.index({ businessId: 1, customerId: 1, productId: 1 }, { unique: true });

export const CustomerPriceRule = model<ICustomerPriceRule>(
  'CustomerPriceRule',
  customerPriceRuleSchema,
);
