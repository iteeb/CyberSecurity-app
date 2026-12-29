import { Service, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { NewUser, SavedUser, UpdateUser, User } from '../models/user.model';


@Service()
export class UserApiService {
  private http = inject(HttpClient);
  private url = `${environment.apiUrl}/users`;

  getAll(): Observable<User[]> {
    return this.http.get<User[]>(this.url);
  }

  add(data: NewUser): Observable<SavedUser> {
    return this.http.post<SavedUser>(this.url, data);
  }

  update(id: User['id'], data: UpdateUser): Observable<SavedUser> {
    return this.http.patch<SavedUser>(`${this.url}/${id}`, data);
  }

  delete(id: User['id']): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}