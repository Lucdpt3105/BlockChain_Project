"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, FacebookAuthProvider, signInWithPopup, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, verifyPasswordResetCode, confirmPasswordReset, signOut, linkWithPopup, EmailAuthProvider, linkWithCredential, reauthenticateWithCredential, updatePassword, updateProfile } from "firebase/auth";

export function firebaseAuth() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  if (Object.values(config).some(value => !value)) throw new Error("Firebase chưa được cấu hình trong client/.env.local.");
  return getAuth(getApps().length ? getApp() : initializeApp(config));
}

export async function registerWithEmail(email, password, username) {
  const credential = await createUserWithEmailAndPassword(firebaseAuth(), email, password);
  if (username) await updateProfile(credential.user, { displayName: username });
  await sendEmailVerification(credential.user);
  return credential.user;
}
export async function loginWithEmail(email, password) { return (await signInWithEmailAndPassword(firebaseAuth(), email, password)).user; }
export async function loginWithFacebook() { return (await signInWithPopup(firebaseAuth(), new FacebookAuthProvider())).user; }
export async function linkFacebook() {
  const user = firebaseAuth().currentUser;
  if (!user) throw new Error("Hãy xác minh danh tính Firebase trước khi liên kết Facebook.");
  return (await linkWithPopup(user, new FacebookAuthProvider())).user;
}
export async function linkEmail(email, password) {
  const user = firebaseAuth().currentUser;
  if (!user) throw new Error("Hãy xác minh danh tính Firebase trước khi liên kết email.");
  const linked = await linkWithCredential(user, EmailAuthProvider.credential(email, password));
  await sendEmailVerification(linked.user);
  return linked.user;
}
export async function resendVerification() {
  const user = firebaseAuth().currentUser;
  if (!user) throw new Error("Hãy đăng nhập Firebase để gửi lại email xác thực.");
  await sendEmailVerification(user);
}
export async function refreshVerifiedUser() {
  const user = firebaseAuth().currentUser;
  if (!user) throw new Error("Hãy đăng nhập Firebase trước.");
  await user.reload();
  return firebaseAuth().currentUser;
}
export async function forgotPassword(email) { await sendPasswordResetEmail(firebaseAuth(), email); }
export async function resetPassword(code, password) { await verifyPasswordResetCode(firebaseAuth(), code); await confirmPasswordReset(firebaseAuth(), code, password); }
export async function changePassword(currentPassword, password) {
  const user = firebaseAuth().currentUser;
  if (!user?.email) throw new Error("Hãy đăng nhập bằng email trước khi đổi mật khẩu.");
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
  await updatePassword(user, password);
}
export async function signOutFirebase() { await signOut(firebaseAuth()); }

export function firebaseError(error) {
  const messages = {
    "auth/email-already-in-use": "Email này đã được dùng. Hãy đăng nhập tài khoản hiện có rồi liên kết trong hồ sơ.",
    "auth/account-exists-with-different-credential": "Email này đã đăng ký bằng phương thức khác. Hãy đăng nhập phương thức đó rồi liên kết Facebook trong hồ sơ.",
    "auth/credential-already-in-use": "Danh tính này đã thuộc tài khoản khác.",
    "auth/invalid-credential": "Email hoặc mật khẩu không đúng.",
    "auth/wrong-password": "Email hoặc mật khẩu không đúng.",
    "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập.",
    "auth/cancelled-popup-request": "Yêu cầu đăng nhập đã bị hủy.",
    "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ Facebook. Hãy cho phép popup rồi thử lại.",
    "auth/unauthorized-domain": "Tên miền này chưa được cho phép trong Firebase Console.",
    "auth/operation-not-allowed": "Phương thức đăng nhập chưa được bật trong Firebase Console.",
    "auth/too-many-requests": "Bạn thử quá nhiều lần. Hãy chờ một lúc rồi thử lại.",
    "auth/weak-password": "Mật khẩu chưa đủ mạnh.",
    "auth/expired-action-code": "Liên kết đã hết hạn. Hãy yêu cầu lại.",
    "auth/invalid-action-code": "Liên kết không hợp lệ hoặc đã được sử dụng.",
  };
  return messages[error?.code] || error?.message || "Không thể xác thực. Hãy thử lại.";
}
