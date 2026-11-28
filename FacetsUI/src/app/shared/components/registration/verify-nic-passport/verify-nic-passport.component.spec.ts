import { TestBed } from '@angular/core/testing';
import { Renderer2 } from '@angular/core';
import { Subject } from 'rxjs';

import { VerifyNicPassportComponent } from './verify-nic-passport.component';
import { TeamMemberService } from 'src/app/modules/team-member/services/team-member.service';
import { VisitorsService } from 'src/app/modules/visitor/services/visitors.service';
import { PublicSiteService } from 'src/app/public/services/public-site.service';
import { ToasterService } from 'src/app/core/services/toaster.service';

describe('VerifyNicPassportComponent - team member search', () => {
  const pending: Subject<any>[] = [];
  const searched: string[] = [];
  const fakeTeamMemberService = {
    searchTeamMember: (value: string) => { searched.push(value); const s = new Subject<any>(); pending.push(s); return s; },
  };

  beforeEach(() => {
    pending.length = 0; searched.length = 0;
    TestBed.configureTestingModule({
      providers: [
        { provide: TeamMemberService, useValue: fakeTeamMemberService },
        { provide: VisitorsService, useValue: {} },
        { provide: PublicSiteService, useValue: {} },
        { provide: ToasterService, useValue: { error: () => { } } },
        { provide: Renderer2, useValue: {} },
      ],
    }).overrideComponent(VerifyNicPassportComponent, { set: { template: '', templateUrl: undefined, styleUrls: [], imports: [] } });
  });

  it('a slow response for a previous search can never overwrite the latest search result', () => {
    const c = TestBed.createComponent(VerifyNicPassportComponent).componentInstance;
    const emitted: any[] = [];
    let started = 0;
    c.sendTeamMemberSearchModel.subscribe((m: any) => emitted.push(m));
    c.searchStarted.subscribe(() => started++);

    c.memberType = 'teamMember';
    c.searchValue = '900000001V';
    c.verifyTeamMember({ invalid: false } as any);
    c.searchValue = '900000002V';
    c.verifyTeamMember({ invalid: false } as any);

    expect(started).toBe(2);
    // Response for the SECOND search arrives first, then the stale response for the FIRST search.
    pending[1].next({ data: { identityType: 'NIC', firstName: 'Second', teamMemberId: 'tm-2' } });
    pending[0].next({ data: { identityType: 'NIC', firstName: 'First', teamMemberId: 'tm-1' } });

    expect(emitted.length).toBe(1);
    expect(emitted[0].firstName).toBe('Second');
    expect(c.isBlocked).toBe(false);
  });

  it('a stale response that arrives before the newer one is also ignored', () => {
    const c = TestBed.createComponent(VerifyNicPassportComponent).componentInstance;
    const emitted: any[] = [];
    c.sendTeamMemberSearchModel.subscribe((m: any) => emitted.push(m));
    c.searchValue = 'A'; c.verifyTeamMember({ invalid: false } as any);
    c.searchValue = 'B'; c.verifyTeamMember({ invalid: false } as any);

    pending[0].next({ data: { identityType: 'NIC', firstName: 'First' } });
    pending[1].next({ data: { identityType: 'NIC', firstName: 'Second' } });

    expect(emitted.map(e => e.firstName)).toEqual(['Second']);
  });
});
