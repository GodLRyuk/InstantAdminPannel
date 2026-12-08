import { Component, DestroyRef, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { environment } from '../../environments/environment';
import { FreeDeliverySettings } from '../components/free-delivery-settings/free-delivery-settings';
import { RestaurantAdminService } from './restaurant-admin.service';
import { AdminRestaurant } from './restaurant.models';
import { ADMIN_CSS } from './restaurants-shared';

@Component({
  selector: 'app-restaurant-delivery-settings',
  imports: [RouterLink, FreeDeliverySettings],
  styles: [ADMIN_CSS],
  template: `
    <div class="bar">
      <h1>Restaurant Delivery Settings</h1>
      <a class="btn ghost" routerLink="/restaurants">Back to restaurants</a>
    </div>
    <div class="card">
      @if (loading()) {
        <p role="status">Loading restaurants…</p>
      } @else if (error()) {
        <p role="alert" class="err">{{ error() }}</p>
        <button type="button" class="btn" (click)="load()">Retry</button>
      } @else if (restaurants().length) {
        <label class="f">
          Restaurant
          <select [disabled]="saving()"
            (change)="selectRestaurant($event)">
            <option value="" [selected]="selectedId() === null">Select a restaurant</option>
            @for (restaurant of restaurants(); track restaurant.id) {
              <option [value]="restaurant.id" [selected]="restaurant.id === selectedId()">
                {{ restaurant.name }} (ID {{ restaurant.id }})
              </option>
            }
          </select>
        </label>
      } @else {
        <p>No restaurants found.</p>
      }
    </div>
    @for (restaurant of selectedRestaurants(); track restaurant.id) {
      <div class="card">
        <app-free-delivery-settings [endpoint]="restaurantEndpoint + restaurant.id + '/'"
          (savingChange)="saving.set($event)" />
      </div>
    }
  `,
})
export class RestaurantDeliverySettings implements OnInit {
  private readonly api = inject(RestaurantAdminService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly restaurantEndpoint = `${environment.apiUrl}/restaurants/admin/restaurants/`;
  readonly restaurants = signal<AdminRestaurant[]>([]);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly selectedId = signal<number | null>(null);
  readonly selectedRestaurants = computed(() =>
    this.restaurants().filter(restaurant => restaurant.id === this.selectedId()),
  );

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error.set('');
    this.loading.set(true);
    this.api.list()
      .pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.loading.set(false)))
      .subscribe({
        next: restaurants => {
          this.restaurants.set(restaurants);
          const id = Number(this.route.snapshot.queryParamMap.get('restaurant'));
          this.selectedId.set(restaurants.some(restaurant => restaurant.id === id) ? id : null);
        },
        error: () => this.error.set('Could not load restaurants.'),
      });
  }

  selectRestaurant(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.selectedId.set(value ? Number(value) : null);
  }
}
