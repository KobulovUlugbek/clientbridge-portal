import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, verifyPassword } from "../server/auth.ts";
test("password derivation uses a salt and rejects wrong passwords",()=>{
 const a=hashPassword("local-demo-password");
 const b=hashPassword("local-demo-password");
 assert.notEqual(a,b);
 assert.equal(verifyPassword("local-demo-password",a),true);
 assert.equal(verifyPassword("wrong-password",a),false);
});
test("malformed hash cannot authenticate",()=>{
 assert.equal(verifyPassword("anything","malformed"),false);
 assert.equal(verifyPassword("anything","abcd:xyz"),false);
});
