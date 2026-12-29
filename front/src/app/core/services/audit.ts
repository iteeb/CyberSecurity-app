import { Service, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuditEntry } from '../models/audit.model';
import { Page } from '../models/vulnerability.model';

@Service()
export class AuditApiService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/audit`;

  list(action: string, page: number, pageSize: number): Observable<Page<AuditEntry>> {
    let params = new HttpParams().set('page', page).set('pageSize', pageSize);
    if (action) params = params.set('action', action); // une valeur vide serait refusée par le back-end
    return this.http.get<Page<AuditEntry>>(this.url, { params });
  }

  clear(action?: string): Observable<{ deleted: number }> {
    let params = new HttpParams();
    if (action) params = params.set('action', action);
    return this.http.delete<{ deleted: number }>(this.url, { params });
  }

  deleteOne(id: number | string): Observable<{ deleted: number }> {
    return this.http.delete<{ deleted: number }>(`${this.url}/${id}`);
  }
}
