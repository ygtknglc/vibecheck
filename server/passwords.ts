import { scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import type { Request, Response, NextFunction, RequestHandler } from 'express';
const derive = promisify(scrypt);
let active = 0;
// Bound expensive work; rejected requests may retry without blocking other API traffic.
export async function passwordHash(password:string,salt:string):Promise<Buffer> {
  if(active>=4)throw Object.assign(new Error('Password service busy'),{status:503});
  active++;
  try{return await derive(password,salt,64) as Buffer;}finally{active--;}
}
export async function verifyPassword(password:string,user:{salt:string;password_hash:string}|undefined) {
  const candidate=await passwordHash(password,user?.salt || 'invalid-account-salt');
  const expected=Buffer.from(user?.password_hash || '', 'hex');
  return !!user && candidate.length===expected.length && timingSafeEqual(candidate,expected);
}
export function asyncRoute(handler:(req:Request,res:Response,next:NextFunction)=>Promise<unknown>):RequestHandler {
  return (req,res,next)=>{void handler(req,res,next).catch(next);};
}
