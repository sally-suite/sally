#!/bin/bash

# Submodule Synchronization Script
# This script provides convenient commands for managing git submodules

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Function to print colored output
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

# Function to show usage
show_usage() {
    echo "Usage: ./sync-submodules.sh [command]"
    echo ""
    echo "Commands:"
    echo "  pull       Pull latest changes from all submodules"
    echo "  push       Push local changes from all submodules"
    echo "  status     Show status of all submodules"
    echo "  update     Update all submodules to latest commit"
    echo "  sync       Sync submodule URLs with .gitmodules"
    echo "  init       Initialize and clone all submodules"
    echo "  foreach    Execute a command in each submodule"
    echo "  help       Show this help message"
    echo ""
    echo "Examples:"
    echo "  ./sync-submodules.sh pull"
    echo "  ./sync-submodules.sh push"
    echo "  ./sync-submodules.sh status"
    echo "  ./sync-submodules.sh foreach 'git status'"
}

# Function to get list of submodule paths
get_submodules() {
    git config --file .gitmodules --get-regexp '^submodule\.' | grep '\.path$' | awk '{print $2}'
}

# Function to pull all submodules
pull_submodules() {
    print_info "Pulling latest changes from all submodules..."
    
    for submodule in $(get_submodules); do
        if [ -d "$submodule" ]; then
            print_info "Pulling $submodule..."
            cd "$submodule"
            
            # Check if there are uncommitted changes
            if [ -n "$(git status --porcelain)" ]; then
                print_warning "Skipping $submodule - uncommitted changes detected"
                cd ..
                continue
            fi
            
            # Get current branch
            current_branch=$(git rev-parse --abbrev-ref HEAD)
            print_info "  Branch: $current_branch"
            
            # Pull changes
            git pull origin "$current_branch"
            cd ..
            print_success "Pulled $submodule"
        else
            print_warning "Submodule $submodule not initialized"
        fi
    done
    
    print_success "Pull completed"
}

# Function to push all submodules
push_submodules() {
    print_info "Pushing local changes from all submodules..."
    
    for submodule in $(get_submodules); do
        if [ -d "$submodule" ]; then
            print_info "Checking $submodule..."
            cd "$submodule"
            
            # Check if there are changes to push
            if [ -n "$(git status --porcelain)" ]; then
                print_info "  Found changes in $submodule"
                
                # Get current branch
                current_branch=$(git rev-parse --abbrev-ref HEAD)
                
                # Stage all changes
                git add -A
                
                # Ask for commit message if there are staged changes
                if [ -n "$(git diff --cached --name-only)" ]; then
                    read -p "  Enter commit message for $submodule [$current_branch]: " commit_msg
                    git commit -m "$commit_msg"
                    
                    # Push changes
                    git push origin "$current_branch"
                    print_success "Pushed changes from $submodule"
                else
                    print_info "  No changes to commit in $submodule"
                fi
            else
                print_info "  No changes in $submodule"
            fi
            
            cd ..
        else
            print_warning "Submodule $submodule not initialized"
        fi
    done
    
    print_success "Push completed"
}

# Function to show status of all submodules
status_submodules() {
    print_info "Status of all submodules:"
    echo ""
    
    for submodule in $(get_submodules); do
        if [ -d "$submodule" ]; then
            print_info "$submodule:"
            cd "$submodule"
            
            # Show current branch
            current_branch=$(git rev-parse --abbrev-ref HEAD)
            echo "  Branch: $current_branch"
            
            # Show remote
            remote=$(git remote get-url origin 2>/dev/null || echo "No remote")
            echo "  Remote: $remote"
            
            # Show latest commit
            latest_commit=$(git log -1 --oneline)
            echo "  Latest: $latest_commit"
            
            # Show if there are uncommitted changes
            if [ -n "$(git status --porcelain)" ]; then
                echo -e "  ${RED}Status: Uncommitted changes${NC}"
            else
                echo -e "  ${GREEN}Status: Clean${NC}"
            fi
            
            # Show if ahead/behind remote
            if [ "$current_branch" != "HEAD" ]; then
                ahead_behind=$(git rev-list --count --left-right "@{u}...HEAD" 2>/dev/null || echo "0 0")
                behind=$(echo $ahead_behind | awk '{print $1}')
                ahead=$(echo $ahead_behind | awk '{print $2}')
                
                if [ "$behind" != "0" ] || [ "$ahead" != "0" ]; then
                    echo "  Remote: Behind $behind commits, Ahead $ahead commits"
                fi
            fi
            
            echo ""
            cd ..
        else
            print_warning "$submodule: Not initialized"
            echo ""
        fi
    done
}

# Function to update all submodules
update_submodules() {
    print_info "Updating all submodules to latest commit..."
    
    # Sync submodule URLs
    git submodule sync
    
    # Update submodules
    git submodule update --init --recursive --remote
    
    print_success "Update completed"
}

# Function to sync submodule URLs
sync_submodules() {
    print_info "Syncing submodule URLs with .gitmodules..."
    
    git submodule sync
    
    print_success "Sync completed"
}

# Function to initialize all submodules
init_submodules() {
    print_info "Initializing and cloning all submodules..."
    
    git submodule update --init --recursive
    
    print_success "Initialization completed"
}

# Function to execute command in each submodule
foreach_submodule() {
    if [ -z "$2" ]; then
        print_error "Please provide a command to execute"
        echo "Example: ./sync-submodules.sh foreach 'git status'"
        exit 1
    fi
    
    command="$2"
    print_info "Executing '$command' in each submodule..."
    echo ""
    
    for submodule in $(get_submodules); do
        if [ -d "$submodule" ]; then
            print_info "$submodule:"
            cd "$submodule"
            eval "$command"
            cd ..
            echo ""
        else
            print_warning "Skipping $submodule - not initialized"
            echo ""
        fi
    done
}

# Main script logic
case "$1" in
    pull)
        pull_submodules
        ;;
    push)
        push_submodules
        ;;
    status)
        status_submodules
        ;;
    update)
        update_submodules
        ;;
    sync)
        sync_submodules
        ;;
    init)
        init_submodules
        ;;
    foreach)
        foreach_submodule "$@"
        ;;
    help|--help|-h|"")
        show_usage
        ;;
    *)
        print_error "Unknown command: $1"
        echo ""
        show_usage
        exit 1
        ;;
esac