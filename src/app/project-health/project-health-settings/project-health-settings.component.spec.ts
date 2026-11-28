import {ComponentFixture, TestBed} from '@angular/core/testing';

import {CHECK_SETTING_TEXTS, ProjectHealthSettingsComponent} from './project-health-settings.component';
import {ProjectHealthArea} from '../../generated/models/project-health-area';
import {ProjectHealthCheckType} from '../../generated/models/project-health-check-type';
import {ProjectHealthSetting} from '../../generated/models/project-health-setting';
import {provideTestDependencies} from '../../../testing/test-providers';

describe('ProjectHealthSettingsComponent', () => {
    let fixture: ComponentFixture<ProjectHealthSettingsComponent>;
    let component: ProjectHealthSettingsComponent;
    let element: HTMLElement;

    const settings: ProjectHealthSetting[] = [
        {type: ProjectHealthCheckType.CONTRACT_SIGNED, area: ProjectHealthArea.CONTRACT, enabled: true},
        // The backend sends the range of a check with a limit
        {type: ProjectHealthCheckType.CONTRACT_DEADLINE, area: ProjectHealthArea.CONTRACT, enabled: true, days: 14, minDays: 0, maxDays: 90},
        {type: ProjectHealthCheckType.RECENT_WORK, area: ProjectHealthArea.ACTIVITY, enabled: false, days: 14, minDays: 1, maxDays: 90},
    ];

    beforeEach(() => {
        TestBed.configureTestingModule({imports: [ProjectHealthSettingsComponent], providers: provideTestDependencies()});
        fixture = TestBed.createComponent(ProjectHealthSettingsComponent);
        component = fixture.componentInstance;
        element = fixture.nativeElement;
        fixture.componentRef.setInput('settings', settings);
        fixture.detectChanges();
    });

    const button = (label: string) => Array.from(element.querySelectorAll('button'))
        .find(candidate => candidate.textContent?.includes(label)) as HTMLButtonElement;

    it('groups the checks by area, with days only for the ones that have a limit', () => {
        expect(Array.from(element.querySelectorAll('[role=rowgroup]')).map(group => group.getAttribute('aria-label')))
            .toEqual(['Contract', 'Activity']);
        expect(element.querySelectorAll('p-inputnumber').length).toBe(2);
        expect(element.textContent).toContain('Work without a signed contract');
    });

    it('disables the days of a check that is off and keeps them', async () => {
        await fixture.whenStable();
        fixture.detectChanges();
        const days = element.querySelectorAll<HTMLInputElement>('p-inputnumber input');
        expect(days[0].disabled).toBeFalse();
        expect(days[1].disabled).toBeTrue();
        expect(days[1].value).toBe('14 days');
    });

    it('saves every check, only after something changed', () => {
        expect(button('Save changes').disabled).toBeTrue();
        const saved: ProjectHealthSetting[][] = [];
        component.save.subscribe(value => saved.push(value));
        component.setDays(ProjectHealthCheckType.CONTRACT_DEADLINE, 30);
        component.setEnabled(ProjectHealthCheckType.CONTRACT_SIGNED, false);
        fixture.detectChanges();
        button('Save changes').click();
        expect(saved).toEqual([[{...settings[0], enabled: false}, {...settings[1], days: 30}, settings[2]]]);
    });

    it('asks for the days when they are empty', () => {
        component.setDays(ProjectHealthCheckType.CONTRACT_DEADLINE, null);
        fixture.detectChanges();
        expect(button('Save changes').disabled).toBeTrue();
        expect(element.textContent).toContain('Enter from 0 to 90 days');
    });

    it('brings the saved values back on Cancel', () => {
        component.setDays(ProjectHealthCheckType.CONTRACT_DEADLINE, 30);
        fixture.detectChanges();
        button('Cancel').click();
        fixture.detectChanges();
        expect(component.draft()).toEqual(settings);
        expect(button('Save changes').disabled).toBeTrue();
    });

    it('keeps what was entered when a save fails', () => {
        component.setDays(ProjectHealthCheckType.CONTRACT_DEADLINE, 30);
        fixture.componentRef.setInput('saving', true);
        fixture.detectChanges();
        fixture.componentRef.setInput('saving', false);
        fixture.detectChanges();
        expect(component.draft()[1].days).toBe(30);
        expect(button('Save changes').disabled).toBeFalse();
    });

    it('shows "Try again" when loading failed', () => {
        fixture.componentRef.setInput('settings', []);
        fixture.componentRef.setInput('loadFailed', true);
        fixture.detectChanges();
        expect(element.textContent).toContain("Couldn't load project health settings");
        expect(button('Try again')).toBeDefined();
    });

    it('keeps a check it does not know without showing it', () => {
        const unknown = {type: 'UNKNOWN_CHECK' as ProjectHealthCheckType, area: ProjectHealthArea.ACTIVITY, enabled: true};
        fixture.componentRef.setInput('settings', [...settings, unknown]);
        fixture.detectChanges();
        const saved: ProjectHealthSetting[][] = [];
        component.save.subscribe(value => saved.push(value));
        component.setDays(ProjectHealthCheckType.CONTRACT_DEADLINE, 30);
        fixture.detectChanges();
        button('Save changes').click();
        expect(element.querySelectorAll('[role=rowgroup] [role=row]').length).toBe(5);
        expect(saved[0][3]).toEqual(unknown);
    });

    it('names every check', () => {
        expect(Object.keys(CHECK_SETTING_TEXTS).sort()).toEqual(Object.values(ProjectHealthCheckType).sort());
    });
});
