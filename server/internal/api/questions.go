package api

import (
	"net/http"

	"github.com/notTag/Phase999/server/internal/adapter"
)

func (handlers handlers) listQuestions(request *http.Request, _ adapter.User) (any, error) {
	values, err := queryValues(request.URL, "project")
	if err != nil {
		return nil, err
	}
	return handlers.adapter.ListQuestions(request.Context(), values.Get("project"))
}

func (handlers handlers) readQuestion(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.Question(request.Context(), request.PathValue("id"))
}

func (handlers handlers) askQuestion(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.AskQuestion(request.Context(), body)
}

func (handlers handlers) answerQuestion(request *http.Request, _ adapter.User) (any, error) {
	body, err := objectIn(request)
	if err != nil {
		return nil, err
	}
	return handlers.adapter.AnswerQuestion(request.Context(), request.PathValue("id"), body)
}

func (handlers handlers) confirmAnswer(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.ConfirmAnswer(request.Context(), request.PathValue("id"))
}

func (handlers handlers) withdrawQuestion(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.WithdrawQuestion(request.Context(), request.PathValue("id"))
}

func (handlers handlers) reopenQuestion(request *http.Request, _ adapter.User) (any, error) {
	return handlers.adapter.ReopenQuestion(request.Context(), request.PathValue("id"))
}
