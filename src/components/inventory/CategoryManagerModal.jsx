import { useState, useEffect, useRef } from 'react';
import {
  X,
  FolderKanban,
  Plus,
  Pencil,
  Trash2,
  Check,
  Loader2,
  AlertCircle,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import {
  createCategory,
  updateCategory,
  deleteCategory,
} from '../../services/inventoryService';

export default function CategoryManagerModal({
  open,
  businessId,
  categories = [],
  onClose,
  onChanged,
}) {
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const [busyId, setBusyId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState(null);
  const isBusyRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setConfirmDeleteId(null);
    setEditingId(null);
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && !creating && !busyId) onClose?.();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, creating, busyId, onClose]);

  if (!open) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    if (isBusyRef.current) return;
    setError(null);

    const trimmed = newName.trim();
    if (!trimmed) {
      setError('Category name is required.');
      return;
    }

    isBusyRef.current = true;
    setCreating(true);
    try {
      await createCategory(businessId, {
        name: trimmed,
        description: newDescription,
        is_active: true,
      });
      setNewName('');
      setNewDescription('');
      await onChanged?.();
    } catch (err) {
      setError(err.message || 'Failed to create category.');
    } finally {
      isBusyRef.current = false;
      setCreating(false);
    }
  };

  const startEdit = (cat) => {
    setEditingId(cat.id);
    setEditName(cat.name || '');
    setEditDescription(cat.description || '');
    setConfirmDeleteId(null);
    setError(null);
  };

  const handleSaveEdit = async (cat) => {
    if (isBusyRef.current) return;
    setError(null);

    const trimmed = editName.trim();
    if (!trimmed) {
      setError('Category name cannot be blank.');
      return;
    }

    isBusyRef.current = true;
    setBusyId(cat.id);
    try {
      await updateCategory(businessId, cat.id, {
        name: trimmed,
        description: editDescription,
        is_active: cat.is_active,
      });
      setEditingId(null);
      await onChanged?.();
    } catch (err) {
      setError(err.message || 'Failed to update category.');
    } finally {
      isBusyRef.current = false;
      setBusyId(null);
    }
  };

  const handleToggleActive = async (cat) => {
    if (isBusyRef.current) return;
    setError(null);

    isBusyRef.current = true;
    setBusyId(cat.id);
    try {
      await updateCategory(businessId, cat.id, {
        name: cat.name,
        description: cat.description,
        is_active: !cat.is_active,
      });
      await onChanged?.();
    } catch (err) {
      setError(err.message || 'Failed to update category status.');
    } finally {
      isBusyRef.current = false;
      setBusyId(null);
    }
  };

  const handleDelete = async (categoryId) => {
    if (isBusyRef.current) return;
    setError(null);

    isBusyRef.current = true;
    setBusyId(categoryId);
    try {
      await deleteCategory(businessId, categoryId);
      setConfirmDeleteId(null);
      await onChanged?.();
    } catch (err) {
      setError(err.message || 'Failed to delete category.');
    } finally {
      isBusyRef.current = false;
      setBusyId(null);
    }
  };

  return (
    <div
      id="category-manager-backdrop"
      className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={() => !creating && !busyId && onClose?.()}
    >
      <div
        id="category-manager-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="category-manager-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-t-[24px] sm:rounded-[24px] border border-[#E5E7EB] shadow-xl w-full max-w-[560px] max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-[#E5E7EB] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-[12px] bg-[#E6F7F7] flex items-center justify-center shrink-0">
              <FolderKanban size={20} className="text-[#009898]" />
            </div>
            <div>
              <h3 id="category-manager-title" className="text-[17px] font-bold text-[#002848]">
                Manage Categories
              </h3>
              <p className="text-[12px] text-[#64748B]">
                Organize products into workspace-scoped categories.
              </p>
            </div>
          </div>
          <button
            id="category-manager-close-btn"
            type="button"
            onClick={() => !creating && !busyId && onClose?.()}
            disabled={creating || Boolean(busyId)}
            className="p-2 rounded-[10px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors disabled:opacity-40"
            aria-label="Close category manager"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-5 flex-1">
          {/* Create form */}
          <form onSubmit={handleCreate} className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[16px] p-4 space-y-3">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64748B]">
              Add New Category
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                id="new-category-name-input"
                type="text"
                placeholder="Category name (e.g. Fasteners)"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  setError(null);
                }}
                disabled={creating}
                className="h-10 bg-white border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
              <input
                id="new-category-desc-input"
                type="text"
                placeholder="Description (optional)"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                disabled={creating}
                className="h-10 bg-white border border-[#E5E7EB] rounded-[12px] px-3.5 text-[13px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#009898] focus:ring-2 focus:ring-[#009898]/20"
              />
            </div>
            <div className="flex justify-end">
              <button
                id="create-category-btn"
                type="submit"
                disabled={creating}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 rounded-[12px] text-[13px] font-semibold text-white bg-[#009898] hover:bg-[#008080] transition-colors disabled:opacity-60"
              >
                {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={15} />}
                Add Category
              </button>
            </div>
          </form>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-[12px] px-3.5 py-2.5"
            >
              <AlertCircle size={16} className="text-[#DC2626] shrink-0 mt-0.5" />
              <p className="text-[12px] text-[#991B1B]">{error}</p>
            </div>
          )}

          {/* Category List */}
          <div className="space-y-2">
            <p className="text-[12px] font-semibold uppercase tracking-wider text-[#64748B]">
              Existing Categories ({categories.length})
            </p>
            {categories.length === 0 ? (
              <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-[14px] py-8 px-4 text-center text-[13px] text-[#64748B]">
                No categories created yet. Add one above to organize your catalog.
              </div>
            ) : (
              <div className="space-y-2">
                {categories.map((cat) => {
                  const isBusy = busyId === cat.id;
                  const isEditing = editingId === cat.id;
                  const isConfirmDelete = confirmDeleteId === cat.id;

                  return (
                    <div
                      key={cat.id}
                      className="border border-[#E5E7EB] rounded-[14px] p-3.5 bg-white flex flex-col gap-2.5"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              disabled={isBusy}
                              aria-label="Edit category name"
                              className="h-9 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898]"
                            />
                            <input
                              type="text"
                              value={editDescription}
                              onChange={(e) => setEditDescription(e.target.value)}
                              disabled={isBusy}
                              placeholder="Description (optional)"
                              aria-label="Edit category description"
                              className="h-9 bg-[#F8FAFC] border border-[#E5E7EB] rounded-[10px] px-3 text-[13px] text-[#111827] focus:outline-none focus:border-[#009898]"
                            />
                          </div>
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              disabled={isBusy}
                              className="px-3 py-1.5 rounded-[10px] text-[12px] font-semibold text-[#64748B] hover:bg-[#F1F5F9]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(cat)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[10px] text-[12px] font-semibold text-white bg-[#002848] hover:bg-[#002040] disabled:opacity-60"
                            >
                              {isBusy ? <Loader2 size={12} className="animate-spin" /> : <Check size={13} />}
                              Save
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[14px] font-bold text-[#002848] truncate">
                                {cat.name}
                              </span>
                              <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                                  cat.is_active
                                    ? 'bg-[#E6F7F7] text-[#007A7A] border border-[#99E2E2]'
                                    : 'bg-[#F1F5F9] text-[#475569] border border-[#CBD5E1]'
                                }`}
                              >
                                {cat.is_active ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            {cat.description && (
                              <p className="text-[12px] text-[#64748B] mt-0.5 break-words">
                                {cat.description}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleActive(cat)}
                              disabled={isBusy}
                              title={cat.is_active ? 'Deactivate category' : 'Activate category'}
                              className="p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#009898] transition-colors disabled:opacity-40"
                            >
                              {cat.is_active ? <ToggleRight size={18} className="text-[#009898]" /> : <ToggleLeft size={18} />}
                            </button>
                            <button
                              type="button"
                              onClick={() => startEdit(cat)}
                              disabled={isBusy}
                              title="Edit category"
                              className="p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#002848] transition-colors disabled:opacity-40"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDeleteId(isConfirmDelete ? null : cat.id)
                              }
                              disabled={isBusy}
                              title="Delete category"
                              className="p-1.5 rounded-[8px] text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition-colors disabled:opacity-40"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      )}

                      {isConfirmDelete && (
                        <div className="flex items-center justify-between gap-2 bg-[#FEF2F2] border border-[#FECACA] rounded-[10px] px-3 py-2">
                          <p className="text-[12px] text-[#991B1B]">
                            Delete category? Linked products become uncategorized.
                          </p>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={isBusy}
                              className="px-2.5 py-1 rounded-[8px] text-[11px] font-semibold bg-white border border-[#E5E7EB] text-[#374151]"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(cat.id)}
                              disabled={isBusy}
                              className="px-2.5 py-1 rounded-[8px] text-[11px] font-semibold bg-[#DC2626] text-white hover:bg-[#B91C1C]"
                            >
                              {isBusy ? 'Deleting…' : 'Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end px-6 py-4 bg-[#F8FAFC] border-t border-[#E5E7EB] shrink-0">
          <button
            type="button"
            onClick={() => !creating && !busyId && onClose?.()}
            disabled={creating || Boolean(busyId)}
            className="min-h-[42px] px-5 py-2 rounded-[12px] text-[14px] font-semibold text-white bg-[#002848] hover:bg-[#002040] transition-colors disabled:opacity-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
