/** Owner: UI shell agent (keys: nav.*, action.*, label.*, ui.*). */
export const uiEn = {
  'nav.main': 'Main navigation',
  'nav.library': 'Library',
  'nav.requirement': 'Requirement',
  'nav.packages': 'Packages',
  'nav.importExport': 'Import/Export',
  'nav.settings': 'Settings',

  'action.skipToContent': 'Skip to main content',
  'action.close': 'Close',
  'action.cancel': 'Cancel',
  'action.confirm': 'Confirm',
  'action.exportBackup': 'Export backup',
  'action.backToLibrary': 'Back to library',

  'label.language': 'Language',
  'label.storageStatus': 'Storage status',
  'label.lastSaved': 'Last saved',
  'label.lastExported': 'Last exported',
  'label.changesSinceExport': 'Changes since export',
  'label.never': 'Never',
  'label.yes': 'Yes',
  'label.no': 'No',
  'label.unknown': 'Unknown',
  'label.required': 'Required',

  'ui.storage.unexportedWarning':
    'You have changes that have not been exported. The browser store is not a backup. Export a complete backup and store the file in a safe place.',
  'ui.storage.loading': 'Reading storage status…',
  'ui.loading': 'Loading…',

  'ui.library.title': 'Library',
  'ui.library.intro': 'Subject areas and requirements in the local library.',
  'ui.library.subjectAreas': 'Subject areas',
  'ui.library.subjectAreasEmpty': 'No subject areas yet. Add subject areas in Settings.',
  'ui.library.requirements': 'Requirements',
  'ui.library.requirementsEmptyTitle': 'No requirements yet',
  'ui.library.requirementsEmpty': 'Create a new requirement or import a JSON backup to get started.',

  'ui.requirement.title': 'Requirement',
  'ui.requirement.emptyTitle': 'No requirement selected',
  'ui.requirement.empty': 'Select a requirement in the library to see its versions and history.',
  'ui.requirement.selected': 'Details for requirement {id} will be shown here.',

  'ui.packages.title': 'Packages',
  'ui.packages.intro': 'Requirement packages refer to exact published requirement versions.',
  'ui.packages.emptyTitle': 'No packages yet',
  'ui.packages.empty': 'Packages you create will be listed here.',

  'ui.importExport.title': 'Import/Export',
  'ui.importExport.intro': 'Files are the backup. The browser store is only a working copy.',
  'ui.importExport.import': 'Import',
  'ui.importExport.importEmpty': 'Import of a complete JSON backup will be available here.',
  'ui.importExport.export': 'Export',
  'ui.importExport.exportEmpty': 'Complete backup, sharing export and export by subject will be available here.',

  'ui.settings.title': 'Settings',
  'ui.settings.intro': 'Library prefix and subject areas with subject prefixes.',
  'ui.settings.emptyTitle': 'No library settings yet',
  'ui.settings.empty': 'Library settings will be available here.',

  'ui.notFound.title': 'Page not found',
  'ui.notFound.text': 'The address does not match any page in the app.',
} as const
