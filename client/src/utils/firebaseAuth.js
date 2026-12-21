"use client";

import { getApp, getApps, initializeApp } from "firebase/app";
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendEmailVerification, sendPasswordResetEmail, verifyPasswordResetCode, confirmPasswordReset, signOut, EmailAuthProvider, linkWithCredential, reauthenticateWithCredential, updatePassword, updateProfile, checkActionCode } from "firebase/auth";
import { GoogleAuthProvider, FacebookAuthProvider, OAuthCredential, signInWithPopup, signInWithCustomToken, sendSignInLinkToEmail, signInWithEmailLink, isSignInWithEmailLink, applyActionCode } from "firebase/auth";

const pendingCredentialKey = "krypt_pending_social";
const verificationEmailKey = "krypt_verification_email";
const verificationSettings = () => ({ url: `${window.location.origin}/login?verified=1`, handleCodeInApp: false });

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

export async function registerWithEmail(email, password, username, sendVerification = true) {
  const credential = await createUserWithEmailAndPassword(firebaseAuth(), email, password);
  if (username) await updateProfile(credential.user, { displayName: username });
  if (sendVerification) await sendEmailVerification(credential.user, verificationSettings());
  return credential.user;
}
export async function loginWithEmail(email, password) { return (await signInWithEmailAndPassword(firebaseAuth(), email, password)).user; }
export async function linkEmail(email, password) {
  const user = firebaseAuth().currentUser;
  if (!user) throw new Error("Hãy xác minh danh tính Firebase trước khi liên kết email.");
  const linked = await linkWithCredential(user, EmailAuthProvider.credential(email, password));
  await sendEmailVerification(linked.user, verificationSettings());
  return linked.user;
}
export async function resendVerification() {
  const user = firebaseAuth().currentUser;
  if (!user) throw new Error("Hãy đăng nhập Firebase để gửi lại email xác thực.");
  await sendEmailVerification(user, verificationSettings());
}

export async function loginWithSocial(providerName) {
  const provider = providerName === "google" ? new GoogleAuthProvider() : new FacebookAuthProvider();
  if (providerName === "facebook") provider.addScope("email");
  if (providerName === "google") provider.setCustomParameters({ prompt: "select_account" });
  try { return (await signInWithPopup(firebaseAuth(), provider)).user; }
  catch (error) {
    if (error.code === "auth/account-exists-with-different-credential") {
      const credential = providerName === "google" ? GoogleAuthProvider.credentialFromError(error) : FacebookAuthProvider.credentialFromError(error);
      if (credential && error.customData?.email) {
        sessionStorage.setItem(pendingCredentialKey, JSON.stringify({ email: error.customData.email.toLowerCase(), credential: credential.toJSON(), createdAt: Date.now() }));
        error.requiresEmailLink = true;
        error.email = error.customData.email;
      }
    }
    throw error;
  }
}

export async function loginWithDiscordToken(token) { return (await signInWithCustomToken(firebaseAuth(), token)).user; }

export async function sendIdentityVerification(email, ticket) {
  const url = new URL("/verify-email", window.location.origin);
  url.searchParams.set("ticket", ticket);
  await sendSignInLinkToEmail(firebaseAuth(), email, { url: url.href, handleCodeInApp: true });
  localStorage.setItem(verificationEmailKey, email);
}

export const savedVerificationEmail = () => localStorage.getItem(verificationEmailKey) || "";
export const isIdentityVerificationLink = () => isSignInWithEmailLink(firebaseAuth(), window.location.href);
export async function finishIdentityVerification(email) {
  const user = (await signInWithEmailLink(firebaseAuth(), email, window.location.href)).user;
  localStorage.removeItem(verificationEmailKey);
  return user;
}
export async function linkPendingSocialCredential(user) {
  const saved = sessionStorage.getItem(pendingCredentialKey);
  if (saved) {
    const pending = JSON.parse(saved);
    if (pending.email === user.email?.toLowerCase() && Date.now() - pending.createdAt < 30 * 60_000) {
      await linkWithCredential(user, OAuthCredential.fromJSON(pending.credential));
    }
    sessionStorage.removeItem(pendingCredentialKey);
  }
}
export async function applyEmailVerification(code) {
  const auth = firebaseAuth();
  const action = await checkActionCode(auth, code);
  await applyActionCode(auth, code);
  return action.data.email?.toLowerCase();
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
    "auth/account-exists-with-different-credential": "Email này đã đăng ký bằng phương thức khác.",
    "auth/credential-already-in-use": "Danh tính này đã thuộc tài khoản khác.",
    "auth/invalid-credential": "Email hoặc mật khẩu không đúng.",
    "auth/wrong-password": "Email hoặc mật khẩu không đúng.",
    "auth/unauthorized-domain": "Tên miền này chưa được cho phép trong Firebase Console.",
    "auth/operation-not-allowed": "Phương thức đăng nhập chưa được bật trong Firebase Console.",
    "auth/too-many-requests": "Bạn thử quá nhiều lần. Hãy chờ một lúc rồi thử lại.",
    "auth/weak-password": "Mật khẩu chưa đủ mạnh.",
    "auth/expired-action-code": "Liên kết đã hết hạn. Hãy yêu cầu lại.",
    "auth/invalid-action-code": "Liên kết không hợp lệ hoặc đã được sử dụng.",
    "auth/popup-closed-by-user": "Bạn đã đóng cửa sổ đăng nhập. Hãy thử lại khi sẵn sàng.",
    "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép cửa sổ bật lên.",
    "auth/missing-email": "Nhà cung cấp chưa chia sẻ email. Hãy cho phép quyền truy cập email rồi thử lại.",
  };
  return messages[error?.code] || error?.message || "Không thể xác thực. Hãy thử lại.";
}
