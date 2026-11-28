import SwiftUI
import MapKit
import Combine

class SearchViewModel: NSObject, ObservableObject, MKLocalSearchCompleterDelegate {
    @Published var searchQuery = ""
    @Published var results: [MKLocalSearchCompletion] = []
    @Published var isSearching = false
    @Published var isSelecting = false
    @Published var selectedCityName: String?
    
    private let completer = MKLocalSearchCompleter()
    private var cancellables = Set<AnyCancellable>()
    private var appState: AppState
    
    init(appState: AppState = AppState.shared) {
        self.appState = appState
        super.init()
        completer.delegate = self
        completer.resultTypes = .address
        
        $searchQuery
            .debounce(for: .milliseconds(400), scheduler: RunLoop.main)
            .sink { [weak self] query in
                if query.isEmpty {
                    self?.results = []
                    self?.isSearching = false
                } else {
                    self?.isSearching = true
                    self?.completer.queryFragment = query
                }
            }
            .store(in: &cancellables)
    }
    
    func completerDidUpdateResults(_ completer: MKLocalSearchCompleter) {
        isSearching = false
        self.results = completer.results
    }
    
    func completer(_ completer: MKLocalSearchCompleter, didFailWithError error: Error) {
        isSearching = false
        print("Search error: \(error.localizedDescription)")
    }
    
    func selectLocation(_ completion: MKLocalSearchCompletion, onComplete: @escaping () -> Void) {
        isSelecting = true
        selectedCityName = completion.title
        
        let searchRequest = MKLocalSearch.Request(completion: completion)
        let search = MKLocalSearch(request: searchRequest)
        search.start { [weak self] response, error in
            guard let self = self,
                  let response = response,
                  let item = response.mapItems.first else {
                DispatchQueue.main.async {
                    self?.isSelecting = false
                }
                return
            }
            
            let coordinate = item.placemark.coordinate
            self.appState.selectLocation(
                coordinate: Coordinate(lat: coordinate.latitude, lon: coordinate.longitude),
                name: completion.title
            )
            
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) {
                self.isSelecting = false
                onComplete()
            }
        }
    }
}
