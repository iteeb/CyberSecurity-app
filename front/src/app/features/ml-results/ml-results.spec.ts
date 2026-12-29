import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MlResults } from './ml-results';

describe('MlResults', () => {
  let component: MlResults;
  let fixture: ComponentFixture<MlResults>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MlResults],
    }).compileComponents();

    fixture = TestBed.createComponent(MlResults);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
