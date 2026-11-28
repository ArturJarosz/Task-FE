export interface SettingsSection {
    key: string;
    label: string;
    icon: string;
    // Shows system parameters, so opening the section reloads them (another user may have changed a value)
    showsSystemParameters: boolean;
}

export interface SettingsSectionGroup {
    label: string;
    sections: SettingsSection[];
}

// Each section is a sub-page at /settings/{key}; add new chapters here and a matching @case in the shell
export const SETTINGS_SECTION_GROUPS: SettingsSectionGroup[] = [
    {
        label: 'Application', sections: [
            {key: 'system-parameters', label: 'System parameters', icon: 'pi pi-sliders-h', showsSystemParameters: true},
            {key: 'appearance', label: 'Appearance', icon: 'pi pi-palette', showsSystemParameters: true},
            {key: 'notifications', label: 'Notifications', icon: 'pi pi-bell', showsSystemParameters: false},
        ]
    },
    {
        label: 'Projects', sections: [
            {key: 'project-types', label: 'Project types', icon: 'pi pi-tags', showsSystemParameters: false},
            {key: 'stage-types', label: 'Stage types', icon: 'pi pi-list', showsSystemParameters: false},
            {key: 'task-types', label: 'Task types', icon: 'pi pi-check-square', showsSystemParameters: false},
            {key: 'project-health', label: 'Project health', icon: 'pi pi-heart', showsSystemParameters: false},
        ]
    },
    {
        label: 'People', sections: [
            {key: 'users', label: 'Users', icon: 'pi pi-users', showsSystemParameters: false},
            {key: 'roles', label: 'Roles', icon: 'pi pi-shield', showsSystemParameters: false},
            {key: 'architect-accounts', label: 'Architect accounts', icon: 'pi pi-id-card', showsSystemParameters: false},
        ]
    },
    {
        label: 'Partners', sections: [
            {key: 'contractor-categories', label: 'Contractor categories', icon: 'pi pi-wrench', showsSystemParameters: false},
            {key: 'supplier-categories', label: 'Supplier categories', icon: 'pi pi-truck', showsSystemParameters: false},
        ]
    },
    {
        label: 'Finance', sections: [
            {key: 'cost-categories', label: 'Cost categories', icon: 'pi pi-wallet', showsSystemParameters: false},
            {key: 'company-cost-categories', label: 'Company cost categories', icon: 'pi pi-briefcase',
                showsSystemParameters: false},
        ]
    },
    {
        label: 'Integrations', sections: [
            {key: 'google-calendar', label: 'Google Calendar', icon: 'pi pi-calendar', showsSystemParameters: true},
        ]
    },
];

export const SETTINGS_SECTIONS: SettingsSection[] = SETTINGS_SECTION_GROUPS.flatMap(group => group.sections);
