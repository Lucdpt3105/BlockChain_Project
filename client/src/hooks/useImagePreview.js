import { useCallback, useEffect, useState } from "react";

const MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

export const useImagePreview = () => {
  const [previewUrl, setPreviewUrl] = useState("");

  const clearPreview = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
  }, []);

  const handleFileChange = useCallback((event) => {
    const input = event.target;
    const file = input.files?.[0];

    setPreviewUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      if (!file) return "";
      if (file.size > MAX_FILE_SIZE) {
        input.setCustomValidity("Ảnh tối đa 25 MB.");
        return "";
      }
      input.setCustomValidity("");
      return URL.createObjectURL(file);
    });
  }, []);

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  return { previewUrl, handleFileChange, clearPreview };
};
