"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { ProfileFormSchema } from "../schemas/artwork";
import { useMarketplace } from "../hooks";
import { api } from "../utils/api";
import AvatarPicker from "./AvatarPicker";

export default function ProfileEditForm() {
  const { currentAccount, connectWallet, updateProfile } = useMarketplace();
  const [feedback, setFeedback] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm({
    resolver: zodResolver(ProfileFormSchema),
    defaultValues: { username: "", bio: "", avatarUrl: "" },
    mode: "onBlur",
  });

  useEffect(() => {
    if (!currentAccount) return;
    let active = true;
    api(`/users/${encodeURIComponent(currentAccount)}`)
      .then(({ user }) => { if (active) reset({ username: user.username || "", bio: user.bio || "", avatarUrl: user.avatarUrl || "" }); })
      .catch(() => { if (active) setFeedback("Chưa tải được hồ sơ. Bạn vẫn có thể điền thông tin mới."); });
    return () => { active = false; };
  }, [currentAccount, reset]);

  const submit = async (values) => {
    setIsSaving(true);
    setFeedback("");
    try {
      await updateProfile(values);
      setFeedback("Đã cập nhật hồ sơ nghệ sĩ.");
    } catch (error) {
      setFeedback(error.message || "Không cập nhật được hồ sơ.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!currentAccount) {
    return <div className="profile-form"><p>Kết nối ví để xem và cập nhật hồ sơ.</p><button className="button primary" onClick={connectWallet} type="button">Kết nối ví</button></div>;
  }

  return (
    <form className="profile-form" onSubmit={handleSubmit(submit)} noValidate>
      <label htmlFor="profile-username">Tên hiển thị</label>
      <input id="profile-username" maxLength={40} {...register("username")} />
      {errors.username && <p className="field-error">{errors.username.message}</p>}

      <label htmlFor="profile-bio">Giới thiệu</label>
      <textarea id="profile-bio" rows={4} maxLength={250} {...register("bio")} />
      {errors.bio && <p className="field-error">{errors.bio.message}</p>}

      <label htmlFor="profile-avatar">URL ảnh đại diện</label>
      <input id="profile-avatar" type="url" {...register("avatarUrl")} placeholder="https://…" />
      <AvatarPicker value={watch("avatarUrl")} onChange={url => setValue("avatarUrl", url, { shouldDirty: true })} />
      {errors.avatarUrl && <p className="field-error">{errors.avatarUrl.message}</p>}

      {feedback && <p className="form-feedback" role="status">{feedback}</p>}
      <button className="button primary" type="submit" disabled={isSaving}>{isSaving ? "Đang lưu…" : "Lưu hồ sơ"}</button>
    </form>
  );
}
