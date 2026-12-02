import { useEffect, useId, useRef, useState } from 'react';
import {
  removePhotoByUrl,
  uploadContestantPhoto,
  validateImageFile,
} from '../../lib/imageUpload';
import { CATEGORIES, categoryLabel } from '../../lib/categories';
import { supabase } from '../../lib/supabase';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { useToast } from '../ui/Toast';

function mapContestantSaveError(error, contestantNumber, category) {
  const code = error?.code || '';
  const message = (error?.message || '').toLowerCase();

  if (code === '23505' || message.includes('duplicate key') || message.includes('contestant_number')) {
    const catLabel = categoryLabel(category);
    return `Number ${contestantNumber} is already used in ${catLabel}.`;
  }

  if (
    code === '42501' ||
    message.includes('row-level security') ||
    message.includes('permission denied')
  ) {
    return 'You do not have permission to do this. Please sign in again.';
  }

  if (
    message.includes('fetch') ||
    message.includes('network') ||
    message.includes('failed to fetch')
  ) {
    return 'Connection problem. Please check your internet and try again.';
  }

  return error?.message || 'Could not save contestant. Please try again.';
}

export default function ContestantFormModal({
  isOpen,
  onClose,
  contestant,
  defaultNumber,
  defaultCategory,
  getNextNumberForCategory,
  onSaved,
}) {
  const toast = useToast();
  const isEditMode = Boolean(contestant);

  const [category, setCategory] = useState('male');
  const [numberInput, setNumberInput] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [newFile, setNewFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [removeExistingPhoto, setRemoveExistingPhoto] = useState(false);

  const [errors, setErrors] = useState({ category: '', number: '', name: '', description: '', photo: '' });
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const submittingRef = useRef(false);
  const fileInputRef = useRef(null);

  const categoryId = useId();
  const categoryErrorId = useId();
  const numberId = useId();
  const numberErrorId = useId();
  const nameId = useId();
  const nameErrorId = useId();
  const descId = useId();
  const descErrorId = useId();
  const photoId = useId();
  const photoErrorId = useId();

  // Seed form from props when modal opens
  useEffect(() => {
    if (!isOpen) return;

    const initCategory = contestant?.category ?? defaultCategory ?? 'male';
    const initNumber = contestant
      ? String(contestant.contestant_number)
      : String(defaultNumber ?? getNextNumberForCategory?.(initCategory) ?? 1);

    setCategory(initCategory);
    setNumberInput(initNumber);
    setName(contestant?.name ?? '');
    setDescription(contestant?.description ?? '');
    setNewFile(null);
    setRemoveExistingPhoto(false);
    setErrors({ category: '', number: '', name: '', description: '', photo: '' });
    setFormError('');
    setConfirmDiscard(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, [isOpen, contestant, defaultNumber, defaultCategory, getNextNumberForCategory]);

  // Update suggested number when category changes (add mode only)
  useEffect(() => {
    if (!isOpen || isEditMode) return;
    if (getNextNumberForCategory) {
      setNumberInput(String(getNextNumberForCategory(category)));
    }
  }, [category, isOpen, isEditMode, getNextNumberForCategory]);

  useEffect(() => {
    if (!newFile) {
      setPreviewUrl('');
      return undefined;
    }
    const objectUrl = URL.createObjectURL(newFile);
    setPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [newFile]);

  const initialCategory = contestant?.category ?? defaultCategory ?? 'male';
  const initialNumber = contestant
    ? String(contestant.contestant_number)
    : String(defaultNumber ?? 1);
  const initialName = contestant?.name ?? '';
  const initialDescription = contestant?.description ?? '';

  const isDirty =
    category !== initialCategory ||
    numberInput !== initialNumber ||
    name !== initialName ||
    description !== initialDescription ||
    Boolean(newFile) ||
    removeExistingPhoto;

  const requestClose = () => {
    if (saving) return;
    if (isDirty && !confirmDiscard) {
      setConfirmDiscard(true);
      return;
    }
    onClose();
  };

  const handleFileChange = (event) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) return;
    const fileError = validateImageFile(file);
    if (fileError) {
      setErrors((prev) => ({ ...prev, photo: fileError }));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setErrors((prev) => ({ ...prev, photo: '' }));
    setNewFile(file);
    setRemoveExistingPhoto(false);
    setConfirmDiscard(false);
  };

  const handleRemovePhoto = () => {
    setNewFile(null);
    setRemoveExistingPhoto(true);
    setErrors((prev) => ({ ...prev, photo: '' }));
    setConfirmDiscard(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const validate = () => {
    const nextErrors = { category: '', number: '', name: '', description: '', photo: '' };

    if (!category || !CATEGORIES.some((c) => c.value === category)) {
      nextErrors.category = 'Please select a category.';
    }

    const parsedNum = Number(numberInput);
    if (!numberInput.trim() || !Number.isInteger(parsedNum) || parsedNum < 1) {
      nextErrors.number = 'Enter a whole number of 1 or higher.';
    }

    const trimmedName = name.trim();
    if (!trimmedName) {
      nextErrors.name = 'Contestant name is required.';
    } else if (trimmedName.length > 100) {
      nextErrors.name = 'Name must be 100 characters or fewer.';
    }

    if (description.length > 500) {
      nextErrors.description = 'Description must be 500 characters or fewer.';
    }

    if (newFile) {
      const photoErr = validateImageFile(newFile);
      if (photoErr) nextErrors.photo = photoErr;
    }

    setErrors(nextErrors);
    return !nextErrors.category && !nextErrors.number && !nextErrors.name && !nextErrors.description && !nextErrors.photo;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current || !supabase) return;

    setFormError('');
    setConfirmDiscard(false);
    if (!validate()) return;

    submittingRef.current = true;
    setSaving(true);

    const parsedNumber = Number(numberInput);
    const trimmedName = name.trim();
    const cleanDescription = description.trim() ? description.trim() : null;
    const oldImageUrl = contestant?.profile_image || null;

    let newlyUploadedUrl = null;

    try {
      if (newFile) {
        newlyUploadedUrl = await uploadContestantPhoto(newFile);
      }

      if (isEditMode) {
        const updatePayload = {
          category,
          contestant_number: parsedNumber,
          name: trimmedName,
          description: cleanDescription,
        };

        if (newlyUploadedUrl) {
          updatePayload.profile_image = newlyUploadedUrl;
        } else if (removeExistingPhoto) {
          updatePayload.profile_image = null;
        }

        const { error: updateError } = await supabase
          .from('contestants')
          .update(updatePayload)
          .eq('id', contestant.id);

        if (updateError) {
          if (newlyUploadedUrl) await removePhotoByUrl(newlyUploadedUrl);
          throw updateError;
        }

        if ((newlyUploadedUrl || removeExistingPhoto) && oldImageUrl) {
          await removePhotoByUrl(oldImageUrl);
        }

        toast.success(`Updated ${trimmedName}.`);
      } else {
        const insertPayload = {
          category,
          contestant_number: parsedNumber,
          name: trimmedName,
          description: cleanDescription,
          profile_image: newlyUploadedUrl || null,
        };

        const { error: insertError } = await supabase
          .from('contestants')
          .insert(insertPayload);

        if (insertError) {
          if (newlyUploadedUrl) await removePhotoByUrl(newlyUploadedUrl);
          throw insertError;
        }

        toast.success(`Added ${trimmedName}.`);
      }

      onClose();
      onSaved();
    } catch (err) {
      setFormError(mapContestantSaveError(err, parsedNumber, category));
    } finally {
      submittingRef.current = false;
      setSaving(false);
    }
  };

  const activePhotoSrc =
    previewUrl || (!removeExistingPhoto ? contestant?.profile_image : '') || '';

  return (
    <Modal
      isOpen={isOpen}
      onClose={requestClose}
      title={isEditMode ? 'Edit Contestant' : 'Add Contestant'}
      maxWidth="max-w-lg"
    >
      <div className="max-h-[75vh] overflow-y-auto pr-1">
        {confirmDiscard && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-warning-200 bg-warning-50 p-3.5 text-sm text-warning-700"
          >
            <p className="font-semibold">You have unsaved changes. Discard changes?</p>
            <div className="mt-2.5 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={() => setConfirmDiscard(false)}>
                Keep editing
              </Button>
              <Button size="sm" variant="danger" onClick={onClose}>
                Discard
              </Button>
            </div>
          </div>
        )}

        {formError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-sm font-medium text-error-700"
          >
            {formError}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Photo */}
          <div>
            <label htmlFor={photoId} className="mb-1.5 block text-sm font-medium text-ink-900">
              Contestant photo
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative aspect-square w-28 shrink-0 overflow-hidden rounded-xl border border-gold-200 bg-gradient-to-br from-royal-100 via-cream-200 to-gold-100">
                {activePhotoSrc ? (
                  <img
                    src={activePhotoSrc}
                    alt={name.trim() || 'Contestant preview'}
                    className="h-full w-full object-cover object-top"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <span className="font-display text-3xl font-bold text-royal-700/80">
                      {(name.trim().charAt(0) || '?').toUpperCase()}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex-1 space-y-2">
                <input
                  ref={fileInputRef}
                  id={photoId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleFileChange}
                  aria-invalid={Boolean(errors.photo)}
                  aria-describedby={errors.photo ? photoErrorId : undefined}
                  className="sr-only"
                />
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {activePhotoSrc ? 'Change photo' : 'Choose photo'}
                  </Button>
                  {activePhotoSrc && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={saving}
                      onClick={handleRemovePhoto}
                    >
                      Remove photo
                    </Button>
                  )}
                </div>
                <p className="text-xs text-ink-500">JPG, PNG, or WebP (max 15 MB, automatically resized).</p>
                {errors.photo && (
                  <p id={photoErrorId} className="text-xs font-medium text-error-700">
                    {errors.photo}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Category */}
          <div>
            <label htmlFor={categoryId} className="mb-1.5 block text-sm font-medium text-ink-900">
              Category
            </label>
            <select
              id={categoryId}
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setConfirmDiscard(false);
                if (errors.category) setErrors((prev) => ({ ...prev, category: '' }));
              }}
              disabled={saving}
              aria-invalid={Boolean(errors.category)}
              aria-describedby={errors.category ? categoryErrorId : undefined}
              className={`min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-base text-ink-900 transition-colors focus:outline-2 focus:outline-offset-0 ${
                errors.category
                  ? 'border-error-600 focus:border-error-600 focus:outline-error-600/20'
                  : 'border-ink-200 focus:border-royal-500 focus:outline-royal-500/20'
              }`}
            >
              {CATEGORIES.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            {errors.category && (
              <p id={categoryErrorId} className="mt-1.5 text-xs font-medium text-error-700">
                {errors.category}
              </p>
            )}
          </div>

          {/* Contestant Number */}
          <div>
            <label htmlFor={numberId} className="mb-1.5 block text-sm font-medium text-ink-900">
              Contestant number
            </label>
            <input
              id={numberId}
              type="number"
              min={1}
              step={1}
              inputMode="numeric"
              value={numberInput}
              onChange={(e) => {
                setNumberInput(e.target.value);
                setConfirmDiscard(false);
                if (errors.number) setErrors((prev) => ({ ...prev, number: '' }));
              }}
              aria-invalid={Boolean(errors.number)}
              aria-describedby={errors.number ? numberErrorId : undefined}
              className={`min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-base text-ink-900 transition-colors focus:outline-2 focus:outline-offset-0 ${
                errors.number
                  ? 'border-error-600 focus:border-error-600 focus:outline-error-600/20'
                  : 'border-ink-200 focus:border-royal-500 focus:outline-royal-500/20'
              }`}
            />
            {errors.number && (
              <p id={numberErrorId} className="mt-1.5 text-xs font-medium text-error-700">
                {errors.number}
              </p>
            )}
          </div>

          {/* Name */}
          <div>
            <label htmlFor={nameId} className="mb-1.5 block text-sm font-medium text-ink-900">
              Full name
            </label>
            <input
              id={nameId}
              type="text"
              maxLength={100}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setConfirmDiscard(false);
                if (errors.name) setErrors((prev) => ({ ...prev, name: '' }));
              }}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? nameErrorId : undefined}
              placeholder="e.g. Hanna Bekele"
              className={`min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-base text-ink-900 placeholder:text-ink-400 transition-colors focus:outline-2 focus:outline-offset-0 ${
                errors.name
                  ? 'border-error-600 focus:border-error-600 focus:outline-error-600/20'
                  : 'border-ink-200 focus:border-royal-500 focus:outline-royal-500/20'
              }`}
            />
            {errors.name && (
              <p id={nameErrorId} className="mt-1.5 text-xs font-medium text-error-700">
                {errors.name}
              </p>
            )}
          </div>

          {/* Description */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor={descId} className="block text-sm font-medium text-ink-900">
                Description <span className="font-normal text-ink-500">(optional)</span>
              </label>
              <span className="text-xs text-ink-500 tabular-nums">{description.length}/500</span>
            </div>
            <textarea
              id={descId}
              rows={3}
              maxLength={500}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                setConfirmDiscard(false);
                if (errors.description) setErrors((prev) => ({ ...prev, description: '' }));
              }}
              aria-invalid={Boolean(errors.description)}
              aria-describedby={errors.description ? descErrorId : undefined}
              placeholder="Short bio, department, or tourism theme"
              className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-base text-ink-900 placeholder:text-ink-400 transition-colors focus:outline-2 focus:outline-offset-0 ${
                errors.description
                  ? 'border-error-600 focus:border-error-600 focus:outline-error-600/20'
                  : 'border-ink-200 focus:border-royal-500 focus:outline-royal-500/20'
              }`}
            />
            {errors.description && (
              <p id={descErrorId} className="mt-1.5 text-xs font-medium text-error-700">
                {errors.description}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2.5 border-t border-ink-100 pt-4 sm:flex-row sm:justify-end">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={requestClose}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              loading={saving}
              className="w-full sm:w-auto"
            >
              Save
            </Button>
          </div>
        </form>
      </div>
    </Modal>
  );
}
