import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Edit2,
  Check,
  Tag,
  FolderTree,
  ChevronRight,
  Sparkles,
  Layers,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { CategoryMeta, SubCategory, Transaction, CategoryBudget } from '../types';
import { CategoryIcon } from './CategoryIcon';

interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: CategoryMeta[];
  onUpdateCategories: (categories: CategoryMeta[]) => void;
  transactions?: Transaction[];
  onUpdateTransactions?: (updater: (prev: Transaction[]) => Transaction[]) => void;
  categoryBudgets?: CategoryBudget[];
  onUpdateCategoryBudgets?: (updater: (prev: CategoryBudget[]) => CategoryBudget[]) => void;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  onClose,
  categories,
  onUpdateCategories,
  transactions = [],
  onUpdateTransactions,
  categoryBudgets = [],
  onUpdateCategoryBudgets,
}) => {
  const [selectedCatName, setSelectedCatName] = useState<string>(
    categories.find((c) => c.name === 'Personal Expenses')?.name || categories[0]?.name || ''
  );
  const [newCategoryName, setNewCategoryName] = useState('');
  const [newCategoryType, setNewCategoryType] = useState<'expense' | 'income'>('expense');
  const [newCategoryColor, setNewCategoryColor] = useState('#6366F1');
  const [showAddCatForm, setShowAddCatForm] = useState(false);

  // Category editing state
  const [editingCategoryName, setEditingCategoryName] = useState<string | null>(null);
  const [tempCategoryName, setTempCategoryName] = useState('');

  // Sub-category input
  const [newSubCatName, setNewSubCatName] = useState('');
  // Sub-category editing state
  const [editingSubId, setEditingSubId] = useState<string | null>(null);
  const [tempSubName, setTempSubName] = useState('');

  // Feedback banner
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentCategory = categories.find((c) => c.name === selectedCatName) || categories[0];

  const showFeedback = (msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => setActionFeedback(null), 3500);
  };

  // 1. Add Category
  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (!trimmed) return;
    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase())) {
      alert('A category with this name already exists.');
      return;
    }

    const newCat: CategoryMeta = {
      name: trimmed,
      type: newCategoryType,
      color: newCategoryColor,
      bgLight: `${newCategoryColor}20`,
      icon: 'Tag',
      subCategories: [],
    };

    const updated = [...categories, newCat];
    onUpdateCategories(updated);
    setSelectedCatName(trimmed);
    setNewCategoryName('');
    setShowAddCatForm(false);
    showFeedback(`Added category "${trimmed}"`);
  };

  // 2. Modify Category Name (Cascades to transactions & budgets)
  const handleSaveCategoryName = (oldName: string) => {
    const trimmed = tempCategoryName.trim();
    if (!trimmed || trimmed === oldName) {
      setEditingCategoryName(null);
      return;
    }

    if (categories.some((c) => c.name.toLowerCase() === trimmed.toLowerCase() && c.name !== oldName)) {
      alert('Another category with this name already exists.');
      return;
    }

    const updated = categories.map((cat) => {
      if (cat.name === oldName) {
        return { ...cat, name: trimmed };
      }
      return cat;
    });

    onUpdateCategories(updated);

    // Cascade to transactions
    if (onUpdateTransactions) {
      onUpdateTransactions((prev) =>
        prev.map((t) => (t.category === oldName ? { ...t, category: trimmed } : t))
      );
    }

    // Cascade to category budgets
    if (onUpdateCategoryBudgets) {
      onUpdateCategoryBudgets((prev) =>
        prev.map((b) => (b.category === oldName ? { ...b, category: trimmed } : b))
      );
    }

    setSelectedCatName(trimmed);
    setEditingCategoryName(null);
    showFeedback(`Renamed category to "${trimmed}"`);
  };

  // 3. Delete Category
  const handleDeleteCategory = (catName: string) => {
    if (categories.length <= 1) {
      alert('You must keep at least one category.');
      return;
    }
    if (
      confirm(
        `Are you sure you want to delete category "${catName}" and its subcategories? Existing transactions will retain their history.`
      )
    ) {
      const updated = categories.filter((c) => c.name !== catName);
      onUpdateCategories(updated);
      setSelectedCatName(updated[0]?.name || '');
      showFeedback(`Deleted category "${catName}"`);
    }
  };

  // 4. Add Sub-Category to current category
  const handleAddSubCategory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentCategory) return;
    const trimmed = newSubCatName.trim();
    if (!trimmed) return;

    if (
      currentCategory.subCategories?.some(
        (s) => s.name.toLowerCase() === trimmed.toLowerCase()
      )
    ) {
      alert('This sub-category already exists in this category.');
      return;
    }

    const newSub: SubCategory = {
      id: `sub_${Date.now()}`,
      name: trimmed,
    };

    const updated = categories.map((c) => {
      if (c.name === currentCategory.name) {
        return {
          ...c,
          subCategories: [...(c.subCategories || []), newSub],
        };
      }
      return c;
    });

    onUpdateCategories(updated);
    setNewSubCatName('');
    showFeedback(`Added sub-category "${trimmed}" to ${currentCategory.name}`);
  };

  // 5. Modify / Rename Sub-Category (Cascades to transactions)
  const handleSaveSubCategoryName = (subId: string) => {
    if (!currentCategory) return;
    const trimmed = tempSubName.trim();
    if (!trimmed) {
      setEditingSubId(null);
      return;
    }

    const targetSub = currentCategory.subCategories?.find((s) => s.id === subId);
    const oldName = targetSub?.name;

    const updated = categories.map((c) => {
      if (c.name === currentCategory.name) {
        return {
          ...c,
          subCategories: (c.subCategories || []).map((s) =>
            s.id === subId ? { ...s, name: trimmed } : s
          ),
        };
      }
      return c;
    });

    onUpdateCategories(updated);

    // Cascade to transactions with this sub-category
    if (onUpdateTransactions && oldName) {
      onUpdateTransactions((prev) =>
        prev.map((t) =>
          t.category === currentCategory.name && t.subCategory === oldName
            ? { ...t, subCategory: trimmed }
            : t
        )
      );
    }

    setEditingSubId(null);
    showFeedback(`Modified sub-category to "${trimmed}"`);
  };

  // 6. Delete Sub-Category
  const handleDeleteSubCategory = (subId: string) => {
    if (!currentCategory) return;
    const targetSub = currentCategory.subCategories?.find((s) => s.id === subId);
    const oldName = targetSub?.name;

    if (
      confirm(
        `Are you sure you want to delete sub-category "${oldName || 'item'}" from ${currentCategory.name}?`
      )
    ) {
      const updated = categories.map((c) => {
        if (c.name === currentCategory.name) {
          return {
            ...c,
            subCategories: (c.subCategories || []).filter((s) => s.id !== subId),
          };
        }
        return c;
      });

      onUpdateCategories(updated);

      // Cascade to transactions: clear deleted subcategory
      if (onUpdateTransactions && oldName) {
        onUpdateTransactions((prev) =>
          prev.map((t) =>
            t.category === currentCategory.name && t.subCategory === oldName
              ? { ...t, subCategory: undefined }
              : t
          )
        );
      }

      showFeedback(`Deleted sub-category "${oldName}"`);
    }
  };

  const presetColors = [
    '#6366F1',
    '#10B981',
    '#3B82F6',
    '#8B5CF6',
    '#EC4899',
    '#F59E0B',
    '#06B6D4',
    '#EF4444',
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
      <div className="relative w-full max-w-4xl rounded-2xl bg-slate-900 border border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-6 py-4 bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-indigo-500/10 text-indigo-400">
              <FolderTree className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Categories & Sub-Categories Manager
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Add, modify, and delete parent categories and their nested sub-categories
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Action feedback toast */}
        {actionFeedback && (
          <div className="bg-emerald-500/10 border-b border-emerald-500/20 px-6 py-2 flex items-center justify-between text-xs text-emerald-400 font-medium animate-in fade-in">
            <div className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5" />
              <span>{actionFeedback}</span>
            </div>
          </div>
        )}

        {/* Content Body: Two Columns (Left: Categories, Right: Sub-Categories) */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 overflow-hidden divide-y md:divide-y-0 md:divide-x divide-slate-800">
          {/* Left Column: Categories List */}
          <div className="md:col-span-5 flex flex-col overflow-hidden p-4 space-y-3 bg-slate-950/30">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-indigo-400" />
                Categories ({categories.length})
              </span>
              <button
                onClick={() => setShowAddCatForm(!showAddCatForm)}
                className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>New Category</span>
              </button>
            </div>

            {/* Add Category Form */}
            {showAddCatForm && (
              <form
                onSubmit={handleAddCategory}
                className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5 animate-in fade-in"
              >
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCategoryName}
                  onChange={(e) => setNewCategoryName(e.target.value)}
                  placeholder="Category name (e.g. Personal Expenses)"
                  className="w-full rounded-lg bg-slate-950 border border-slate-700 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
                />

                <div className="flex items-center justify-between gap-2">
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setNewCategoryType('expense')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        newCategoryType === 'expense'
                          ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                          : 'text-slate-400'
                      }`}
                    >
                      Expense
                    </button>
                    <button
                      type="button"
                      onClick={() => setNewCategoryType('income')}
                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        newCategoryType === 'income'
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'text-slate-400'
                      }`}
                    >
                      Income
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    {presetColors.slice(0, 4).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewCategoryColor(c)}
                        className={`h-4 w-4 rounded-full border ${
                          newCategoryColor === c ? 'ring-2 ring-white scale-110' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                </div>

                <div className="flex justify-end gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddCatForm(false)}
                    className="px-2 py-1 text-[11px] text-slate-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold"
                  >
                    Save Category
                  </button>
                </div>
              </form>
            )}

            {/* Scrollable Categories List */}
            <div className="flex-1 overflow-y-auto space-y-1 pr-1">
              {categories.map((cat) => {
                const isSelected = currentCategory?.name === cat.name;
                const isEditing = editingCategoryName === cat.name;

                return (
                  <div
                    key={cat.name}
                    className={`flex items-center justify-between px-3 py-2 rounded-xl text-xs transition-all ${
                      isSelected
                        ? 'bg-slate-800 text-white font-semibold shadow-sm border border-slate-700'
                        : 'text-slate-300 hover:bg-slate-900/80 hover:text-white'
                    }`}
                  >
                    {isEditing ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={tempCategoryName}
                          onChange={(e) => setTempCategoryName(e.target.value)}
                          className="flex-1 rounded bg-slate-950 border border-emerald-500 px-2 py-1 text-xs text-white outline-none"
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleSaveCategoryName(cat.name);
                            if (e.key === 'Escape') setEditingCategoryName(null);
                          }}
                        />
                        <button
                          onClick={() => handleSaveCategoryName(cat.name)}
                          className="p-1 rounded bg-emerald-500 text-slate-950"
                          title="Save Name"
                        >
                          <Check className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => setEditingCategoryName(null)}
                          className="p-1 rounded bg-slate-700 text-slate-300"
                          title="Cancel"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setSelectedCatName(cat.name)}
                        className="flex items-center gap-2.5 flex-1 text-left truncate mr-2"
                      >
                        <CategoryIcon category={cat.name} size={15} showBg={isSelected} />
                        <span className="truncate">{cat.name}</span>
                        <span className="text-[10px] text-slate-500 ml-auto mr-1 font-mono">
                          ({cat.subCategories?.length || 0})
                        </span>
                      </button>
                    )}

                    {!isEditing && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingCategoryName(cat.name);
                            setTempCategoryName(cat.name);
                          }}
                          className="p-1 text-slate-400 hover:text-white rounded hover:bg-slate-700"
                          title="Rename Category"
                        >
                          <Edit2 className="h-3 w-3" />
                        </button>
                        <button
                          onClick={() => handleDeleteCategory(cat.name)}
                          className="p-1 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-700"
                          title="Delete Category"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Column: Sub-Categories of Selected Category */}
          <div className="md:col-span-7 flex flex-col overflow-hidden p-5 space-y-4">
            {currentCategory ? (
              <>
                {/* Selected Category Header Banner */}
                <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CategoryIcon category={currentCategory.name} size={20} showBg />
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{currentCategory.name}</h3>
                        <span
                          className={`text-[10px] px-2 py-0.2 rounded-full font-bold uppercase ${
                            currentCategory.type === 'expense'
                              ? 'bg-rose-500/15 text-rose-300'
                              : 'bg-emerald-500/15 text-emerald-300'
                          }`}
                        >
                          {currentCategory.type}
                        </span>
                      </div>
                      <span className="text-xs text-slate-400">
                        {currentCategory.subCategories?.length || 0} sub-categories defined
                      </span>
                    </div>
                  </div>

                  <span className="text-[11px] font-mono text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 px-2.5 py-1 rounded-lg">
                    Add • Modify • Delete
                  </span>
                </div>

                {/* Add Sub-Category Form */}
                <form onSubmit={handleAddSubCategory} className="flex gap-2">
                  <input
                    type="text"
                    value={newSubCatName}
                    onChange={(e) => setNewSubCatName(e.target.value)}
                    placeholder={`Add sub-category to ${currentCategory.name} (e.g. Books, Fees)...`}
                    className="flex-1 rounded-xl bg-slate-950 border border-slate-800 px-3.5 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!newSubCatName.trim()}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs shadow-sm transition-all"
                  >
                    Add Sub-Category
                  </button>
                </form>

                {/* Sub-Categories List with Add / Modify / Delete Actions */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                  {!currentCategory.subCategories || currentCategory.subCategories.length === 0 ? (
                    <div className="p-8 text-center rounded-xl bg-slate-950/40 border border-slate-800/80">
                      <Tag className="h-7 w-7 text-slate-600 mx-auto mb-2" />
                      <p className="text-xs font-semibold text-slate-400">No sub-categories yet.</p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Add specific items (e.g. "Education Expenses", "Transport Expenses", "Food Expenses") to track granular percentages!
                      </p>
                    </div>
                  ) : (
                    currentCategory.subCategories.map((sub, idx) => {
                      const isEditing = editingSubId === sub.id;

                      return (
                        <div
                          key={sub.id}
                          className="p-3 rounded-xl bg-slate-950 border border-slate-800/90 flex items-center justify-between text-xs hover:border-slate-700 transition-colors"
                        >
                          {isEditing ? (
                            <div className="flex items-center gap-2 flex-1 mr-2">
                              <input
                                type="text"
                                value={tempSubName}
                                onChange={(e) => setTempSubName(e.target.value)}
                                className="flex-1 rounded-lg bg-slate-900 border border-emerald-500 px-2.5 py-1 text-xs text-white outline-none"
                                autoFocus
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveSubCategoryName(sub.id);
                                  if (e.key === 'Escape') setEditingSubId(null);
                                }}
                              />
                              <button
                                onClick={() => handleSaveSubCategoryName(sub.id)}
                                className="p-1 rounded bg-emerald-500 text-slate-950 font-bold"
                                title="Save changes"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => setEditingSubId(null)}
                                className="p-1 rounded bg-slate-800 text-slate-400 hover:text-white"
                                title="Cancel"
                              >
                                <X className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2.5 flex-1">
                              <span className="text-[10px] font-mono text-slate-500">
                                ({String.fromCharCode(97 + (idx % 26))})
                              </span>
                              <span className="font-semibold text-slate-200">{sub.name}</span>
                            </div>
                          )}

                          {!isEditing && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                onClick={() => {
                                  setEditingSubId(sub.id);
                                  setTempSubName(sub.name);
                                }}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                                title="Modify / Rename Sub-Category"
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteSubCategory(sub.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-slate-800 transition-colors"
                                title="Delete Sub-Category"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-500">
                Select a category on the left to manage its sub-categories.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
