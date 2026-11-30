import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MasterService } from '../../services/auth.service';

import { Stock } from './stock';

describe('Stock', () => {
  let component: Stock;
  let fixture: ComponentFixture<Stock>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Stock],
      providers: [{
        provide: MasterService,
        useValue: {
          getAllstock: () => of([]),
          getAllProducts: () => of([]),
        },
      }],
    }).compileComponents();

    fixture = TestBed.createComponent(Stock);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('filters the product dropdown by name or barcode and shows the matching thumbnail', async () => {
    const milk = { id: 1, name: 'Milk', barcode: '00123', image: null, image_url: '/milk.jpg' };
    const bread = { id: 2, name: 'Bread', barcode: null, image: null };
    component.products = [milk, bread];
    const modal: HTMLElement = fixture.nativeElement;
    modal.querySelector<HTMLButtonElement>('.add-btn')!.click();
    await fixture.whenStable();
    modal.querySelector<HTMLButtonElement>('#productSelect')!.click();
    await fixture.whenStable();
    const search = modal.querySelector<HTMLInputElement>('.product-dropdown input')!;
    search.value = ' 0012 ';
    search.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(component.filteredProducts).toEqual([milk]);
    const option = modal.querySelector<HTMLButtonElement>('.product-options button')!;
    expect(option.textContent).toContain('00123');
    expect(option.querySelector('img')?.getAttribute('src')).toBe('/milk.jpg');
    option.click();
    expect(component.stockData.product).toBe(milk.id);

    component.productSearchTerm = 'BREAD';
    expect(component.filteredProducts).toEqual([bread]);
  });
});
