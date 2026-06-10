import type { PickerState } from '../../types';

export const ADD_NEW_VALUE = '__ADD_NEW__';

export type SelectOption = NonNullable<PickerState['options']>[number];
export type SelectOptionSection = {
  title: string;
  data: SelectOption[];
  showHeader: boolean;
};

export const MAX_VISIBLE_OPTIONS = 12;
export const TWO_COLUMN_OPTION_LIMIT = 6;

export const normalizeText = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

export const isAddNewOption = (option?: SelectOption) => option?.value === ADD_NEW_VALUE;

export const getLegacyAddNewOption = (picker: PickerState) =>
  [...(picker.options ?? []), ...(picker.allOptions ?? [])].find(isAddNewOption);

export const canShowAddNew = (picker: PickerState) =>
  Boolean(picker.allowAddNew || picker.isAdminField || getLegacyAddNewOption(picker));

export const getAddNewLabel = (picker: PickerState) => {
  if (picker.addNewLabel) return picker.addNewLabel;
  const legacyLabel = getLegacyAddNewOption(picker)?.label?.replace(/^\+\s*/, '').trim();
  return legacyLabel || 'Agregar nueva opción';
};

export const getVisibleOptions = (options: SelectOption[] | undefined, query: string) => {
  if (!options || !Array.isArray(options)) return [];

  const normalizedQuery = normalizeText(query);

  return options
    .filter(
      (option) =>
        option &&
        typeof option === 'object' &&
        !isAddNewOption(option) &&
        option.label &&
        option.value !== undefined &&
        option.label.trim() !== ''
    )
    .filter((option) =>
      normalizedQuery ? normalizeText(option.label).includes(normalizedQuery) : true
    );
};

const getSectionTitle = (label: string) => {
  const firstLetter = normalizeText(label).charAt(0).toUpperCase();
  return /^[A-Z]$/.test(firstLetter) ? firstLetter : '#';
};

export const buildOptionSections = (options: SelectOption[], groupingThreshold = MAX_VISIBLE_OPTIONS): SelectOptionSection[] => {
  if (options.length <= groupingThreshold) {
    return [{ title: '', data: options, showHeader: false }];
  }

  const grouped = options.reduce<Record<string, SelectOption[]>>((acc, option) => {
    const title = getSectionTitle(option.label);
    acc[title] = acc[title] ?? [];
    acc[title].push(option);
    return acc;
  }, {});

  return Object.keys(grouped)
    .sort((a, b) => {
      if (a === '#') return -1;
      if (b === '#') return 1;
      return a.localeCompare(b);
    })
    .map((title) => ({
      title,
      showHeader: true,
      data: grouped[title].sort((a, b) => normalizeText(a.label).localeCompare(normalizeText(b.label))),
    }));
};

export const optionKey = (option: SelectOption, index: number) =>
  `${String(option.value)}-${option.label}-${index}`;

export const shouldUseTwoColumnOptions = (
  picker: PickerState,
  optionCount: number,
) => {
  if (picker.optionLayout === 'grid') return true;
  if (picker.optionLayout === 'list') return false;
  return optionCount > 0 && optionCount <= TWO_COLUMN_OPTION_LIMIT;
};
