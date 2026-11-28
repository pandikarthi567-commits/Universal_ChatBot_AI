const mongoose = require('mongoose');
module.exports = mongoose.model('LoginOtp', new mongoose.Schema({
 email: {type:String,required:true,unique:true}, challenge: {type:String,required:true},
 digest: {type:String,required:true}, attempts: {type:Number,required:true},
 expires_at: {type:Date,required:true,index:{expires:0}},
 delivery_status: {type:String,enum:["pending","accepted"],default:"pending"}, delivery_provider: {type:String,default:null},
 next_send: {type:Date,required:true}, user_id: {type:Number,default:null}
}));
