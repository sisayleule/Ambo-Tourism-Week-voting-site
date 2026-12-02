import { useRef, useState } from 'react';
import { categoryLabel } from '../../lib/categories';
import { removePhotoByUrl } from '../../lib/imageUpload';
import { supabase } from '../../lib/supabase';
import Button from '../ui/Button';
import Modal from '../ui/Modal';
import { useToast } from '../ui/Toast';

export default function DeleteContestantModal({
  isOpen,
  onClose,
  contestant,
  voteCount,
  onDeleted,
}) {
  const toast = useToast();
  const [deleting, setDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const deletingRef = useRef(false);

  const handleClose = () => {
    if (deleting) return;
    setErrorMessage('');
    onClose();
  };

  const handleDelete = async () => {
    if (!contestant || !supabase || deletingRef.current) return;

    deletingRef.current = true;
    setDeleting(true);
    setErrorMessage('');

    try {
      const { error } = await supabase
        .from('contestants')
        .delete()
        .eq('id', contestant.id);

      if (error) {
        if (
          error.code === '42501' ||
          error.message?.toLowerCase().includes('row-level security') ||
          error.message?.toLowerCase().includes('permission denied')
        ) {
          throw new Error('You do not have permission to do this. Please sign in again.');
        }
        throw new Error('Could not delete contestant. Please try again.');
      }

      if (contestant.profile_image) {
        await removePhotoByUrl(contestant.profile_image);
      }

      toast.success(`Deleted ${contestant.name}.`);
      onClose();
      onDeleted();
    } catch (err) {
      setErrorMessage(err?.message || 'Could not delete contestant. Please try again.');
    } finally {
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const hasKnownVotes = typeof voteCount === 'number' && !Number.isNaN(voteCount);
  const warningText = hasKnownVotes
    ? `This also permanently deletes all ${voteCount} ${voteCount === 1 ? 'vote' : 'votes'} for this contestant.`
    : 'This also permanently deletes all votes for this contestant.';

  const catLabel = contestant?.category ? categoryLabel(contestant.category) : null;
  const modalTitle = contestant
    ? `Delete ${catLabel ? `${catLabel} ` : ''}${contestant.name}?`
    : 'Delete contestant?';

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={modalTitle}
    >
      <p className="text-sm leading-relaxed text-ink-700">{warningText}</p>

      {errorMessage && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-sm font-medium text-error-700"
        >
          {errorMessage}
        </div>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          disabled={deleting}
          onClick={handleClose}
          className="w-full sm:w-auto"
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="danger"
          loading={deleting}
          onClick={handleDelete}
          className="w-full sm:w-auto"
        >
          Delete
        </Button>
      </div>
    </Modal>
  );
}
