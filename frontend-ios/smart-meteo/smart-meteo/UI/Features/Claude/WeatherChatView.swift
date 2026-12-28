import SwiftUI
import Combine

@MainActor
final class WeatherChatViewModel: ObservableObject {
    static let maxCharacters = 500

    @Published private(set) var turns: [ChatTurn] = []
    @Published private(set) var isAnswering = false
    @Published private(set) var errorMessage: String?
    @Published var draft = ""

    var cleanDraft: String { draft.trimmingCharacters(in: .whitespacesAndNewlines) }

    var canSend: Bool {
        !isAnswering && !cleanDraft.isEmpty && cleanDraft.count <= Self.maxCharacters
    }

    /// Dopo un errore l'ultima domanda è rimasta senza risposta.
    var canRetry: Bool { !isAnswering && errorMessage != nil && turns.last?.role == .user }

    func send(_ question: String, lat: Double, lon: Double, place: String?) {
        guard !isAnswering else { return }
        turns.append(ChatTurn(role: .user, text: question))
        answer(lat: lat, lon: lon, place: place)
    }

    func retry(lat: Double, lon: Double, place: String?) {
        guard canRetry else { return }
        answer(lat: lat, lon: lon, place: place)
    }

    func reset() {
        guard !isAnswering else { return }
        turns = []
        errorMessage = nil
    }

    private func answer(lat: Double, lon: Double, place: String?) {
        errorMessage = nil
        isAnswering = true
        Task {
            defer { isAnswering = false }
            do {
                guard let token = try await AuthService.shared.getValidToken() else {
                    throw ClaudeError.sessionExpired
                }
                let text = try await ClaudeService.shared.ask(
                    turns: turns, lat: lat, lon: lon, place: place, token: token
                )
                turns.append(ChatTurn(role: .assistant, text: text))
                HapticManager.light()
            } catch {
                let known = (error as? ClaudeError) ?? .unavailable
                errorMessage = known.localizedDescription
                HapticManager.error()
            }
        }
    }
}

/// Le domande aperte: «Nel 1985 oggi com'era il tempo a Rimini?».
struct WeatherChatView: View {
    @ObservedObject var viewModel: WeatherChatViewModel
    let lat: Double
    let lon: Double
    let place: String?

    @EnvironmentObject private var appState: AppState
    @Environment(\.dismiss) private var dismiss
    /// Il consenso a mandare domanda e posizione ad Anthropic. Le linee guida
    /// dell'App Store lo chiedono prima del primo invio, non nelle note legali.
    @AppStorage("smart-meteo-claude-consent") private var hasConsented = false
    @State private var isLoginPresented = false
    @FocusState private var isFieldFocused: Bool

    var body: some View {
        NavigationStack {
            Group {
                if !appState.isAuthenticated {
                    login
                } else if !hasConsented {
                    consent
                } else {
                    conversation
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Duet.page)
            .navigationTitle("Chiedi a Claude")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button {
                        dismiss()
                    } label: {
                        Image(systemName: "xmark")
                    }
                    .accessibilityLabel("Chiudi")
                }
                if !viewModel.turns.isEmpty {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            viewModel.reset()
                        } label: {
                            Image(systemName: "square.and.pencil")
                        }
                        .disabled(viewModel.isAnswering)
                        .accessibilityLabel("Nuova conversazione")
                    }
                }
            }
        }
        .sheet(isPresented: $isLoginPresented) {
            LoginView()
        }
    }

    // MARK: - Prima di cominciare

    private var login: some View {
        ContentUnavailableView {
            Label("Serve l'accesso", systemImage: "person.crop.circle")
        } description: {
            Text("Le domande a Claude sono riservate a chi ha un account, con un limite giornaliero.")
        } actions: {
            Button("Accedi") { isLoginPresented = true }
                .buttonStyle(.borderedProminent)
        }
    }

    private var consent: some View {
        ContentUnavailableView {
            Label("Prima di iniziare", systemImage: "hand.raised")
        } description: {
            Text("Le tue domande, il nome e le coordinate della località visualizzata vengono inviati ad Anthropic, che gestisce Claude, per preparare la risposta. Non scrivere dati personali. Le risposte possono contenere errori.")
        } actions: {
            Button("Accetta e continua") { hasConsented = true }
                .buttonStyle(.borderedProminent)
        }
    }

    // MARK: - Conversazione

    private var conversation: some View {
        ScrollViewReader { proxy in
            ScrollView {
                LazyVStack(alignment: .leading, spacing: 12) {
                    if viewModel.turns.isEmpty { suggestions }

                    ForEach(viewModel.turns) { turn in
                        ChatBubble(turn: turn).id(turn.id)
                    }

                    if viewModel.isAnswering {
                        HStack(spacing: 10) {
                            ProgressView()
                            Text("Sto cercando nei dati…").foregroundStyle(.secondary)
                        }
                        .font(.subheadline)
                        .id("attesa")
                    }

                    if let message = viewModel.errorMessage {
                        VStack(alignment: .leading, spacing: 8) {
                            Label(message, systemImage: "exclamationmark.triangle")
                                .foregroundStyle(Duet.orangeRed)
                            if viewModel.canRetry {
                                Button("Riprova") {
                                    viewModel.retry(lat: lat, lon: lon, place: place)
                                }
                                .buttonStyle(.bordered)
                            }
                        }
                        .font(.subheadline)
                        .id("errore")
                    }
                }
                .padding(16)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: viewModel.isAnswering) { _, answering in
                withAnimation {
                    if answering {
                        proxy.scrollTo("attesa", anchor: .bottom)
                    } else if viewModel.errorMessage != nil {
                        proxy.scrollTo("errore", anchor: .bottom)
                    } else if let last = viewModel.turns.last {
                        // In cima alla risposta: è da lì che si comincia a leggere.
                        proxy.scrollTo(last.id, anchor: .top)
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom) { composer }
    }

    private var suggestions: some View {
        VStack(alignment: .leading, spacing: 10) {
            Text("Il tempo di oggi e dei prossimi giorni, o di qualunque giorno dal 1940.")
                .foregroundStyle(.secondary)
                .padding(.bottom, 4)

            ForEach(ChatText.suggestions(place: place), id: \.self) { question in
                Button {
                    ask(question)
                } label: {
                    Text(question)
                        .multilineTextAlignment(.leading)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                        .background(
                            RoundedRectangle(cornerRadius: Duet.rSmall, style: .continuous)
                                .fill(Duet.surface)
                        )
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var composer: some View {
        VStack(alignment: .trailing, spacing: 4) {
            if viewModel.cleanDraft.count > WeatherChatViewModel.maxCharacters {
                Text("\(viewModel.cleanDraft.count)/\(WeatherChatViewModel.maxCharacters) caratteri")
                    .font(.caption)
                    .foregroundStyle(Duet.orangeRed)
            }
            HStack(alignment: .bottom, spacing: 10) {
                TextField("Fai una domanda", text: $viewModel.draft, axis: .vertical)
                    .lineLimit(1...5)
                    .focused($isFieldFocused)
                    .padding(.horizontal, 14)
                    .padding(.vertical, 11)
                    .background(
                        RoundedRectangle(cornerRadius: 22, style: .continuous).fill(Duet.surface)
                    )

                Button {
                    let question = viewModel.cleanDraft
                    viewModel.draft = ""
                    ask(question)
                } label: {
                    Image(systemName: "arrow.up")
                        .font(.body.weight(.semibold))
                        .frame(width: 44, height: 44)
                        .foregroundStyle(.white)
                        .background(Circle().fill(.tint))
                }
                .disabled(!viewModel.canSend)
                .opacity(viewModel.canSend ? 1 : 0.4)
                .accessibilityLabel("Invia")
            }
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 10)
        .background(.bar)
    }

    private func ask(_ question: String) {
        isFieldFocused = false
        viewModel.send(question, lat: lat, lon: lon, place: place)
    }
}

private struct ChatBubble: View {
    let turn: ChatTurn

    private var isUser: Bool { turn.role == .user }

    var body: some View {
        HStack {
            if isUser { Spacer(minLength: 48) }
            Text(turn.text)
                .textSelection(.enabled)
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 14)
                .padding(.vertical, 11)
                .background(
                    RoundedRectangle(cornerRadius: 18, style: .continuous)
                        .fill(isUser ? AnyShapeStyle(TintShapeStyle().opacity(0.18)) : AnyShapeStyle(Duet.surface))
                )
            if !isUser { Spacer(minLength: 24) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel(isUser ? "Tu: \(turn.text)" : "Claude: \(turn.text)")
    }
}

enum ChatText {
    static func suggestions(place: String?) -> [String] {
        let dove = place.map { " a \($0)" } ?? " qui"
        return [
            "Nel 1985 oggi com'era il tempo\(dove)?",
            "La temperatura di oggi è normale per il periodo?",
            "Quando conviene andare a correre domani?",
            "Posso stendere il bucato oggi?"
        ]
    }
}
