import { Component, input, model, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminUser } from '../models/user.model';

export function driverName(driver: AdminUser): string {
  return `${driver.first_name ?? ''} ${driver.last_name ?? ''}`.trim() || driver.username;
}

@Component({
  selector: 'app-driver-assignment-dialog',
  imports: [FormsModule],
  templateUrl: './driver-assignment-dialog.html',
  styleUrl: './order-dialog.css',
})
export class DriverAssignmentDialog {
  readonly orderNumber = input.required<string>();
  readonly drivers = input.required<AdminUser[]>();
  readonly loading = input.required<boolean>();
  readonly assigning = input.required<boolean>();
  readonly error = input.required<string>();
  readonly selectedDriverId = model<number | null>(null);
  readonly close = output<void>();
  readonly retry = output<void>();
  readonly confirm = output<void>();

  readonly driverName = driverName;
}
