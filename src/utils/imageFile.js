/** Ảnh API nhận: JPG, PNG, WEBP và HEIC/HEIF (ảnh iPhone, BE tự đổi sang JPG khi lưu). */
export const IMAGE_ACCEPT = '.jpg,.jpeg,.png,.webp,.heic,.heif,image/jpeg,image/png,image/webp,image/heic,image/heif'

export const IMAGE_LABEL = 'JPG, PNG, WEBP hoặc HEIC'

/** Trình duyệt trên Windows thường không ghi loại cho tệp HEIC nên chỉ xét đuôi tệp. */
export function isAllowedImage(file) {
  if (!/\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)) return false
  if (/\.(heic|heif)$/i.test(file.name)) return true
  return file.type.startsWith('image/')
}
