import {ContractStatus} from '../../generated/models/contract-status';
import {ProjectHealthArea} from '../../generated/models/project-health-area';
import {ProjectHealthCheck} from '../../generated/models/project-health-check';
import {ProjectHealthCheckType} from '../../generated/models/project-health-check-type';
import {ProjectHealthItem} from '../../generated/models/project-health-item';
import {ProjectHealthItemType} from '../../generated/models/project-health-item-type';
import {ProjectHealthLevel} from '../../generated/models/project-health-level';
import {ProjectHealthResult} from '../../generated/models/project-health-result';
import {healthCheckLink, healthCheckText, healthIssues, healthLabel, healthSortValue} from './project-health-texts';

const TODAY = new Date(2026, 10, 25);
const {FAILED, WARNING, PASSED} = ProjectHealthResult;

describe('project health texts', () => {
    const check = (type: ProjectHealthCheckType, result: ProjectHealthResult, items: ProjectHealthItem[] = []): ProjectHealthCheck =>
        ({type, result, items, area: ProjectHealthArea.CONTRACT});
    const text = (type: ProjectHealthCheckType, result: ProjectHealthResult, items: ProjectHealthItem[] = []) => {
        const {title, detail} = healthCheckText(check(type, result, items), TODAY);
        // Money is written with no-break spaces
        return [title, detail.replace(/ /g, ' ')];
    };

    it('says what is wrong with the contract', () => {
        const type = ProjectHealthCheckType.CONTRACT_SIGNED;
        expect(text(type, WARNING, [{contractStatus: ContractStatus.OFFER}]))
            .toEqual(["Contract isn't signed", 'Work is in progress on an offer']);
        expect(text(type, WARNING, [{contractStatus: ContractStatus.ACCEPTED}]))
            .toEqual(["Contract isn't signed", 'Work is in progress on an accepted offer']);
        expect(text(type, FAILED, [{contractStatus: ContractStatus.REJECTED}]))
            .toEqual(['Contract rejected', 'The project is still open']);
        expect(text(type, FAILED, [{contractStatus: ContractStatus.TERMINATED}]))
            .toEqual(['Contract terminated', 'The project is still open']);
    });

    it('says how far the contract deadline is', () => {
        const type = ProjectHealthCheckType.CONTRACT_DEADLINE;
        expect(text(type, FAILED, [{date: '2026-09-17'}])).toEqual(['Contract deadline passed', '17.09.2026, 69 days ago']);
        expect(text(type, FAILED, [{date: '2026-11-24'}])).toEqual(['Contract deadline passed', '24.11.2026, yesterday']);
        expect(text(type, WARNING, [{date: '2026-11-25'}])).toEqual(['Contract deadline is close', '25.11.2026, today']);
        expect(text(type, WARNING, [{date: '2026-12-01'}])).toEqual(['Contract deadline is close', '01.12.2026, in 6 days']);
    });

    it('counts the late stages and names the upcoming ones too', () => {
        const type = ProjectHealthCheckType.STAGE_DEADLINES;
        const late: ProjectHealthItem = {name: 'Concept', date: '2026-11-16', result: FAILED};
        const soon: ProjectHealthItem = {name: 'Interior', date: '2026-11-28', result: WARNING};
        expect(text(type, FAILED, [late, soon]))
            .toEqual(['1 stage past its deadline', 'Concept (9 days ago), Interior (in 3 days)']);
        expect(text(type, FAILED, [late, late])[0]).toBe('2 stages past their deadline');
        expect(text(type, WARNING, [soon])).toEqual(['1 stage due soon', 'Interior (in 3 days)']);
    });

    it('names three items at most and counts the rest', () => {
        const items = ['A', 'B', 'C', 'D', 'E'].map(name => ({name}));
        expect(text(ProjectHealthCheckType.STAGE_DEADLINES_SET, WARNING, items))
            .toEqual(['5 stages without a deadline', 'A, B, C and 2 more']);
        expect(text(ProjectHealthCheckType.STAGE_DEADLINES_SET, WARNING)).toEqual(['No stages yet', 'Work is in progress']);
        expect(text(ProjectHealthCheckType.STAGES_WITHIN_CONTRACT, WARNING, [{name: 'A', date: '2027-01-30'}]))
            .toEqual(['1 stage ends after the contract deadline', 'A (30.01.2027)']);
    });

    it('names an installment by its stage, and one without a stage as the deposit', () => {
        expect(text(ProjectHealthCheckType.INSTALLMENTS_ON_TIME, FAILED, [{name: 'Concept', amount: 8000, date: '2026-11-10'}]))
            .toEqual(['1 installment overdue', 'Concept (8000,00 zł, due 10.11.2026)']);
        expect(text(ProjectHealthCheckType.INSTALLMENT_DUE_DATES_SET, WARNING, [{}, {name: 'Concept'}]))
            .toEqual(['2 installments without a due date', 'Deposit, Concept']);
        expect(text(ProjectHealthCheckType.FINISHED_STAGES_PAID, WARNING, [{name: 'Concept', amount: 12000}]))
            .toEqual(['1 finished stage not paid', 'Concept (12 000,00 zł)']);
    });

    it('names the stages without an installment', () => {
        const stage = (name: string): ProjectHealthItem => ({itemType: ProjectHealthItemType.STAGE, name});
        expect(text(ProjectHealthCheckType.STAGE_INSTALLMENTS_SET, WARNING, [stage('Concept')]))
            .toEqual(['1 stage without an installment', 'Concept']);
        expect(text(ProjectHealthCheckType.STAGE_INSTALLMENTS_SET, WARNING, [stage('Concept'), stage('Interior')]))
            .toEqual(['2 stages without an installment', 'Concept, Interior']);
    });

    it('says what the installments add up to instead of the contract value', () => {
        const total: ProjectHealthItem = {itemType: ProjectHealthItemType.CONTRACT, amount: 35000, expectedAmount: 68000};
        expect(text(ProjectHealthCheckType.INSTALLMENTS_MATCH_CONTRACT, WARNING, [total]))
            .toEqual(["Installments don't add up to the contract value", '35 000,00 zł instead of 68 000,00 zł']);
    });

    it('says when work was last logged', () => {
        const type = ProjectHealthCheckType.RECENT_WORK;
        expect(text(type, WARNING, [{itemType: ProjectHealthItemType.LAST_WORK, date: '2026-11-03'}]))
            .toEqual(['No work logged for 22 days', 'Last on 03.11.2026']);
        expect(text(type, WARNING, [{itemType: ProjectHealthItemType.PROJECT_START, date: '2026-10-01'}]))
            .toEqual(['No work logged yet', 'The project started on 01.10.2026']);
    });

    it('has a text without details for every passed check', () => {
        Object.values(ProjectHealthCheckType).forEach(type => {
            const [title, detail] = text(type, PASSED);
            expect(title).not.toBe('');
            expect(detail).toBe('');
        });
    });

    it('links each issue to where it can be fixed', () => {
        const route = (type: ProjectHealthCheckType, items: ProjectHealthItem[] = []) =>
            healthCheckLink(check(type, WARNING, items), 5).route?.join('/');
        expect(route(ProjectHealthCheckType.CONTRACT_SIGNED)).toBeUndefined();
        expect(route(ProjectHealthCheckType.STAGE_DEADLINES, [{itemId: 8}])).toBe('/projects/5/stages/8');
        expect(route(ProjectHealthCheckType.STAGE_DEADLINES, [{itemId: 8}, {itemId: 9}])).toBe('/projects/5/stages');
        expect(route(ProjectHealthCheckType.STAGE_DEADLINES_SET)).toBe('/projects/5/stages');
        expect(route(ProjectHealthCheckType.STAGES_WITHIN_CONTRACT)).toBe('/projects/5/timeline');
        expect(route(ProjectHealthCheckType.RECENT_WORK)).toBe('/projects/5/stages');
        expect(route(ProjectHealthCheckType.INSTALLMENTS_MATCH_CONTRACT)).toBe('/projects/5/finance');
        const installments = healthCheckLink(check(ProjectHealthCheckType.INSTALLMENTS_ON_TIME, FAILED), 5);
        expect(installments.route?.join('/')).toBe('/projects/5/finance');
        expect(installments.queryParams).toEqual({tab: 'installments'});
    });

    it('lists the issues with the failed checks first, and counts them in the label', () => {
        const health = {
            level: ProjectHealthLevel.PROBLEMS,
            checks: [check(ProjectHealthCheckType.CONTRACT_SIGNED, WARNING), check(ProjectHealthCheckType.CONTRACT_DEADLINE, PASSED),
                check(ProjectHealthCheckType.STAGE_DEADLINES, FAILED)]
        };
        expect(healthIssues(health).map(issue => issue.type))
            .toEqual([ProjectHealthCheckType.STAGE_DEADLINES, ProjectHealthCheckType.CONTRACT_SIGNED]);
        expect(healthLabel(health)).toBe('1 problem, 1 warning');
        expect(healthLabel({level: ProjectHealthLevel.WARNINGS, checks: [health.checks[0]]})).toBe('1 warning');
        expect(healthLabel({level: ProjectHealthLevel.NO_ISSUES, checks: []})).toBe('No issues');
    });

    it('sorts the worst project first, and one that is not checked as missing', () => {
        const failed = check(ProjectHealthCheckType.STAGE_DEADLINES, FAILED);
        const value = (level: ProjectHealthLevel, checks: ProjectHealthCheck[] = []) => healthSortValue({level, checks})!;
        const sorted = [value(ProjectHealthLevel.PROBLEMS, [failed, failed]), value(ProjectHealthLevel.PROBLEMS, [failed]),
            value(ProjectHealthLevel.WARNINGS, [failed]), value(ProjectHealthLevel.NO_ISSUES)];
        expect([...sorted].sort((a, b) => a - b)).toEqual(sorted);
        expect(healthSortValue({level: ProjectHealthLevel.NOT_CHECKED, checks: []})).toBeNull();
        expect(healthSortValue(undefined)).toBeNull();
    });
});
