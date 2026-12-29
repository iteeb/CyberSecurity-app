import { Service, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { DashboardFilter, DashboardStats } from '../models/dashboard.model';
import { Page, Vulnerability, VulnerabilityQuery } from '../models/vulnerability.model';
import { PredictionRequest, PredictionResult, TaskResults } from '../models/prediction.model';
import { FigureInfo } from '../models/figure.model';
import { RecommendationPage, RecommendationQuery } from '../models/recommendation.model';
import { SegmentationResult } from '../models/segmentation.model';
import { ChatAnswer } from '../models/chat.model';
import { MonitoringData } from '../models/monitoring.model';


@Service()
export class ThreatService {
  private http = inject(HttpClient);
  private api = environment.apiUrl;

  // ---------- Dashboard ----------
  getDashboardStats(filter: DashboardFilter): Observable<DashboardStats> {
    return this.http.get<DashboardStats>(`${this.api}/dashboard/stats`, {
      params: this.filterParams(filter),
    });
  }

  getPriorityVulnerabilities(filter: DashboardFilter, limit = 10): Observable<Vulnerability[]> {
    return this.http.get<Vulnerability[]>(`${this.api}/dashboard/priority`, {
      params: this.filterParams(filter).set('limit', limit),
    });
  }

  // n'envoie au back que les filtres renseignés (une valeur vide serait refusée par la validation)
  private filterParams(f: DashboardFilter): HttpParams {
    let params = new HttpParams();
    if (f.severity) params = params.set('severity', f.severity);
    if (f.vendor) params = params.set('vendor', f.vendor);
    if (f.monthFrom) params = params.set('monthFrom', f.monthFrom);
    if (f.monthTo) params = params.set('monthTo', f.monthTo);
    return params;
  }

  // ---------- Catalogue ----------
  getVulnerabilities(q: VulnerabilityQuery): Observable<Page<Vulnerability>> {
    let params = new HttpParams().set('page', q.page).set('pageSize', q.pageSize);
    if (q.search?.trim()) params = params.set('search', q.search.trim());
    if (q.severity) params = params.set('severity', q.severity);
    if (q.vendor) params = params.set('vendor', q.vendor);
    return this.http.get<Page<Vulnerability>>(`${this.api}/vulnerabilities`, { params });
  }

  getVendors(): Observable<string[]> {
    return this.http.get<string[]>(`${this.api}/vulnerabilities/vendors`);
  }

  // ---------- Recommandations ----------
  getRecommendations(q: RecommendationQuery): Observable<RecommendationPage> {
    const params = this.recoParams(q).set('page', q.page).set('pageSize', q.pageSize);
    return this.http.get<RecommendationPage>(`${this.api}/recommendations`, { params });
  }

  // rapport CSV (toutes les lignes du filtre) : le token doit partir dans l'en-tête,
  // donc on télécharge avec HttpClient (blob) et non avec un simple lien
  exportRecommendations(f: { priority: string; vendor: string }): Observable<Blob> {
    return this.http.get(`${this.api}/recommendations/export`, {
      params: this.recoParams(f),
      responseType: 'blob',
    });
  }

  private recoParams(f: { priority: string; vendor: string }): HttpParams {
    let params = new HttpParams();
    if (f.priority) params = params.set('priority', f.priority);
    if (f.vendor) params = params.set('vendor', f.vendor);
    return params;
  }

  // ---------- Machine Learning ----------
  predict(req: PredictionRequest): Observable<PredictionResult> {
    return this.http.post<PredictionResult>(`${this.api}/ml/predict`, req);
  }

  getMlResults(): Observable<TaskResults[]> {
    return this.http.get<TaskResults[]>(`${this.api}/ml/results`);
  }

  // ---------- Segmentation ----------
  getSegmentation(): Observable<SegmentationResult> {
    return this.http.get<SegmentationResult>(`${this.api}/segmentation`);
  }

  // ---------- Figures des notebooks (images protégées par le token) ----------
  getFigureList(): Observable<FigureInfo[]> {
    return this.http.get<FigureInfo[]>(`${this.api}/figures`);
  }

  getFigure(name: string): Observable<Blob> {
    return this.http.get(`${this.api}/figures/${name}`, { responseType: 'blob' });
  }

  askChat(question: string): Observable<ChatAnswer> {
    return this.http.post<ChatAnswer>(`${this.api}/chat`, { question });
  }

  getMonitoring(): Observable<MonitoringData> {
    return this.http.get<MonitoringData>(`${this.api}/ml/monitoring`);
  }
}
